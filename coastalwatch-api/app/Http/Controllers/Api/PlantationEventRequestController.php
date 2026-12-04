<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\EventSeedlingAllocation;
use App\Models\InventoryMovement;
use App\Models\MangroveSpecies;
use App\Models\PlantationEventRequest;
use App\Models\PlantingEvent;
use App\Models\RestorationSite;
use App\Models\SeedlingInventory;
use App\Models\User;
use App\Notifications\EventRequestDateTakenNotification;
use App\Notifications\EventRequestSubmittedNotification;
use App\Notifications\EventRequestReviewedNotification;
use App\Notifications\EventRequestStatusNotification;
use App\Notifications\NewPlantingEventNotification;
use App\Services\EventSeedlingDispatchService;
use App\Services\MangroveInventoryMatcher;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Validation\ValidationException;

class PlantationEventRequestController extends Controller
{
    public function __construct(private MangroveInventoryMatcher $inventoryMatcher)
    {
    }

    /** Public — anyone can submit a plantation event request. */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'contact_address'       => 'required|string|max:500',
            'contact_phone'         => 'required|string|max:30',
            'preferred_restoration_site_id' => 'required|exists:restoration_sites,id',
            'seedling_quantities'   => 'required|array|min:1',
            'seedling_quantities.*' => 'required|integer|min:1|max:1000000',
            'organization_name'    => 'required|string|max:255',
            'contact_person'       => 'required|string|max:255',
            'contact_email'        => 'required|email|max:255',
            'event_name'           => 'required|string|max:255',
            'description'          => 'nullable|string|max:2000',
            'preferred_date'       => 'required|date|after_or_equal:today',
            'preferred_location'   => 'nullable|string|max:255',
            'expected_participants'=> 'required|integer|min:1|max:500',
            'purpose'              => 'nullable|string|max:2000',
        ]);

        $preferredDate = Carbon::parse($validated['preferred_date'])->toDateString();
        if ($this->findDateConflict($preferredDate) !== null) {
            throw ValidationException::withMessages([
                'preferred_date' => ['This preferred date is already unavailable because another event has been approved. Please choose another date.'],
            ]);
        }

        $quantities = $this->validateSeedlingQuantities(
            $validated['seedling_quantities'],
            (int) $validated['preferred_restoration_site_id'],
        );
        $validated['seedling_quantities'] = $quantities;
        $validated['target_species'] = array_map('intval', array_keys($quantities));
        $validated['seedlings_requested'] = array_sum($quantities);

        if ($request->user()) $validated['requester_id'] = $request->user()->id;
        $req = PlantationEventRequest::create($validated);

        // Notify all menro, staff, and admin users
        $reviewers = User::whereIn('role', ['menro', 'staff', 'admin'])
            ->where('is_active', true)->get();
        Notification::send($reviewers, new EventRequestSubmittedNotification($req));

        // FCM push — after HTTP response
        $reqId = $req->id;
        $orgName = $req->organization_name;
        $eventName = $req->event_name;
        $preferredDate = $req->preferred_date;
        dispatch(function () use ($reqId, $orgName, $eventName, $preferredDate) {
            try {
                $tokens = \App\Models\User::whereIn('role', ['menro', 'staff', 'admin'])
                    ->whereNotNull('fcm_token')
                    ->pluck('fcm_token')
                    ->toArray();
                if (! empty($tokens)) {
                    $dateStr = $preferredDate instanceof \Carbon\Carbon
                        ? $preferredDate->toDateString()
                        : (string) $preferredDate;
                    app(\App\Services\FcmService::class)->sendToMultiple(
                        $tokens,
                        'New Event Request',
                        "{$orgName} submitted '{$eventName}' for {$dateStr}.",
                        ['type' => 'event_request_submitted', 'request_id' => (string) $reqId]
                    );
                }
            } catch (\Throwable $e) {
                \Illuminate\Support\Facades\Log::warning('FCM event request submitted notification failed: ' . $e->getMessage());
            }
        })->afterResponse();

        return response()->json([
            'message' => 'Your plantation event request has been submitted. The MENRO Admin will review it shortly.',
            'request' => $req,
        ], 201);
    }

    /** Automatically cancel any pending event requests whose preferred date has already passed. */
    public static function cancelExpiredPending(): int
    {
        return PlantationEventRequest::where('status', 'pending')
            ->whereDate('preferred_date', '<', now()->toDateString())
            ->update([
                'status'      => 'cancelled',
                'admin_notes' => 'Automatically cancelled (past due date).',
                'reviewed_at' => now(),
            ]);
    }

    /** menro / staff / admin — list all requests. */
    public function index(Request $request): JsonResponse
    {
        self::cancelExpiredPending();

        $requests = PlantationEventRequest::with(['reviewer:id,name', 'plantingEvent.seedlingAllocations'])
            ->when($request->status, fn($q) => $q->where('status', $request->status))
            ->when($request->search, fn($q) => $q->where(function ($q) use ($request) {
                $q->where('organization_name', 'like', "%{$request->search}%")
                  ->orWhere('event_name', 'like', "%{$request->search}%")
                  ->orWhere('contact_person', 'like', "%{$request->search}%");
            }))
            ->latest()
            ->paginate($request->per_page ?? 20);

        return response()->json($requests);
    }

    private function validateSeedlingQuantities(array $quantities, int $siteId): array
    {
        $normalized = [];
        $claimedInventory = [];
        foreach ($quantities as $speciesId => $quantity) {
            if (!ctype_digit((string) $speciesId) || !MangroveSpecies::whereKey((int) $speciesId)->exists()) {
                throw ValidationException::withMessages([
                    'seedling_quantities' => ['Choose valid mangrove species.'],
                ]);
            }

            $species = MangroveSpecies::findOrFail((int) $speciesId);
            $entries = $this->inventoryEntriesForSite($siteId, $species);
            $available = $entries->sum(fn (SeedlingInventory $entry) => max(
                0,
                $this->inventoryBalance($entry) - ($claimedInventory[$entry->id] ?? 0),
            ));
            if ((int) $quantity > $available) {
                $speciesLabel = $species->local_name ?: $species->scientific_name;
                throw ValidationException::withMessages([
                    "seedling_quantities.{$speciesId}" => [
                        "{$speciesLabel} has only {$available} seedlings available for the selected site.",
                    ],
                ]);
            }

            $remaining = (int) $quantity;
            foreach ($entries as $entry) {
                $entryId = (int) $entry->id;
                $entryAvailable = max(
                    0,
                    $this->inventoryBalance($entry) - ($claimedInventory[$entryId] ?? 0),
                );
                $claimed = min($remaining, $entryAvailable);
                if ($claimed > 0) {
                    $claimedInventory[$entryId] = ($claimedInventory[$entryId] ?? 0) + $claimed;
                    $remaining -= $claimed;
                }
                if ($remaining === 0) {
                    break;
                }
            }

            $normalized[(int) $speciesId] = (int) $quantity;
        }

        return $normalized;
    }

    private function inventoryEntriesForSite(int $siteId, MangroveSpecies $species, bool $lock = false)
    {
        return $this->inventoryQuery($species)
            ->where(function ($query) use ($siteId) {
                $query->where('restoration_site_id', $siteId)
                    ->orWhereNull('restoration_site_id');
            })
            ->orderByRaw('CASE WHEN restoration_site_id = ? THEN 0 ELSE 1 END', [$siteId])
            ->orderBy('date_received')
            ->orderBy('id')
            ->when($lock, fn ($query) => $query->lockForUpdate())
            ->get();
    }

    private function inventoryEntriesFor(PlantingEvent $event, MangroveSpecies $species, bool $lock = false)
    {
        return $this->inventoryEntriesForSite((int) $event->restoration_site_id, $species, $lock);
    }

    private function inventoryQuery(MangroveSpecies $species)
    {
        $names = $this->inventoryMatcher->queryNamesFor($species);

        return SeedlingInventory::query()
            ->whereIn(DB::raw('LOWER(TRIM(species_name))'), $names)
            ->withSum('movements', 'quantity');
    }

    private function inventoryBalance(SeedlingInventory $entry): int
    {
        if ($entry->movements_sum_quantity !== null) {
            return max(0, (int) $entry->movements_sum_quantity);
        }

        return max(
            0,
            (int) $entry->beginning_stock
                + (int) $entry->quantity_received
                - (int) $entry->quantity_planted
                - (int) $entry->quantity_damaged,
        );
    }

    private function ensureOpeningMovement(SeedlingInventory $entry, int $balance, int $userId): void
    {
        if ($entry->movements_sum_quantity !== null || $balance < 1) {
            return;
        }

        $entry->movements()->create([
            'recorded_by' => $userId,
            'type' => 'stock_in',
            'quantity' => $balance,
            'movement_date' => now()->toDateString(),
            'note' => 'Opening stock recorded before event dispatch tracking.',
        ]);
    }

    /** menro / staff / admin — single request. */
    public function show(PlantationEventRequest $plantationEventRequest): JsonResponse
    {
        return response()->json(
            $plantationEventRequest->load(['reviewer:id,name', 'plantingEvent.seedlingAllocations'])
        );
    }

    /** MENRO dispatches requested quantities from eligible site/global inventory. */
    public function dispatch(Request $request, PlantationEventRequest $plantationEventRequest): JsonResponse
    {
        $validated = $request->validate([
            'quantities' => 'required|array|min:1',
            'quantities.*' => 'required|integer|min:1|max:1000000',
        ]);

        $allocations = DB::transaction(function () use ($validated, $plantationEventRequest) {
            $eventRequest = PlantationEventRequest::query()
                ->lockForUpdate()
                ->findOrFail($plantationEventRequest->id);
            if ($eventRequest->status !== 'approved' || !$eventRequest->plantingEvent) {
                throw ValidationException::withMessages([
                    'request' => ['Approve and schedule this request before dispatching seedlings.'],
                ]);
            }

            $event = PlantingEvent::query()->lockForUpdate()->findOrFail($eventRequest->plantingEvent->id);
            if (in_array($event->status, ['completed', 'cancelled', 'closed'], true)) {
                throw ValidationException::withMessages([
                    'request' => ['Seedlings cannot be dispatched to an event that is completed or cancelled.'],
                ]);
            }
            $requested = $eventRequest->seedling_quantities ?? [];
            $created = [];

            foreach ($validated['quantities'] as $speciesId => $requestedDispatch) {
                $speciesId = (int) $speciesId;
                $quantity = (int) $requestedDispatch;
                $originallyRequested = (int) ($requested[$speciesId] ?? 0);
                if ($originallyRequested < 1) {
                    throw ValidationException::withMessages([
                        'quantities' => ["Species {$speciesId} was not included in this request."],
                    ]);
                }

                $previouslyDispatched = (int) EventSeedlingAllocation::query()
                    ->where('plantation_event_request_id', $eventRequest->id)
                    ->where('mangrove_species_id', $speciesId)
                    ->sum('dispatched_quantity');
                if ($previouslyDispatched + $quantity > $originallyRequested) {
                    throw ValidationException::withMessages([
                        "quantities.{$speciesId}" => ["Only " . max(0, $originallyRequested - $previouslyDispatched) . ' seedlings remain to be dispatched for this species.'],
                    ]);
                }

                $species = MangroveSpecies::findOrFail($speciesId);
                $entries = $this->inventoryEntriesFor($event, $species, true);
                $available = $entries->sum(fn (SeedlingInventory $entry) => $this->inventoryBalance($entry));
                if ($quantity > $available) {
                    throw ValidationException::withMessages([
                        "quantities.{$speciesId}" => ["Only {$available} seedlings are available for this species at the event site."],
                    ]);
                }

                $remaining = $quantity;
                foreach ($entries as $entry) {
                    $balance = $this->inventoryBalance($entry);
                    if ($balance < 1) {
                        continue;
                    }
                    $this->ensureOpeningMovement($entry, $balance, (int) auth()->id());
                    $dispatched = min($balance, $remaining);
                    $entry->movements()->create([
                        'recorded_by' => auth()->id(),
                        'type' => 'dispatch_out',
                        'quantity' => -$dispatched,
                        'movement_date' => now()->toDateString(),
                        'note' => "Dispatched to event {$event->name} (request #{$eventRequest->id}).",
                    ]);
                    $created[] = EventSeedlingAllocation::create([
                        'plantation_event_request_id' => $eventRequest->id,
                        'planting_event_id' => $event->id,
                        'seedling_inventory_id' => $entry->id,
                        'mangrove_species_id' => $species->id,
                        'dispatched_by' => auth()->id(),
                        'dispatched_quantity' => $dispatched,
                    ]);
                    $remaining -= $dispatched;
                    if ($remaining === 0) {
                        break;
                    }
                }
            }

            return $created;
        });

        $reqId       = $plantationEventRequest->id;
        $reqUserId   = $plantationEventRequest->user_id;
        $eventName   = $plantationEventRequest->plantingEvent?->name ?? $plantationEventRequest->event_name;
        $totalDisp   = collect($allocations)->sum('dispatched_quantity');
        $actorId     = (int) auth()->id();
        dispatch(function () use ($reqId, $reqUserId, $eventName, $totalDisp, $actorId) {
            try {
                $fcm = app(\App\Services\FcmService::class);
                if ($reqUserId) {
                    $fcm->notifyUserId(
                        (int) $reqUserId,
                        'Seedlings Dispatched 🌱',
                        "{$totalDisp} seedling(s) have been dispatched for \"{$eventName}\".",
                        ['type' => 'seedlings_dispatched', 'request_id' => (string) $reqId]
                    );
                }
                $fcm->notifyRoles(
                    ['field_worker', 'menro', 'admin', 'staff'],
                    'Seedlings Dispatched 🌱',
                    "{$totalDisp} seedling(s) dispatched to \"{$eventName}\".",
                    ['type' => 'seedlings_dispatched', 'request_id' => (string) $reqId],
                    $actorId
                );
            } catch (\Throwable $e) {
                \Illuminate\Support\Facades\Log::warning('FCM seedling dispatch notification failed: ' . $e->getMessage());
            }
        })->afterResponse();

        return response()->json([
            'message' => 'Seedlings dispatched to the event.',
            'allocations' => $allocations,
            'request' => $plantationEventRequest->fresh()->load('plantingEvent.seedlingAllocations'),
        ], 201);
    }

    /** Return all dispatched seedlings that were not reported as planted. */
    public function returnRemaining(PlantationEventRequest $plantationEventRequest): JsonResponse
    {
        $returned = DB::transaction(function () use ($plantationEventRequest) {
            $eventRequest = PlantationEventRequest::query()
                ->lockForUpdate()
                ->findOrFail($plantationEventRequest->id);
            $event = $eventRequest->plantingEvent;
            if (!$event || !in_array($event->status, ['completed', 'cancelled'], true)) {
                throw ValidationException::withMessages([
                    'event' => ['Unused seedlings can be returned after the event is completed or cancelled.'],
                ]);
            }
            return app(EventSeedlingDispatchService::class)->returnUnused(
                $event,
                auth()->user(),
                "Unused seedlings returned from event request #{$eventRequest->id}.",
            );
        });

        if ($returned > 0) {
            $reqId     = $plantationEventRequest->id;
            $eventName = $plantationEventRequest->plantingEvent?->name ?? $plantationEventRequest->event_name;
            $actorId   = (int) auth()->id();
            dispatch(function () use ($reqId, $eventName, $returned, $actorId) {
                try {
                    app(\App\Services\FcmService::class)->notifyRoles(
                        ['menro', 'admin', 'staff'],
                        'Seedlings Returned to Inventory ♻️',
                        "{$returned} unused seedling(s) from \"{$eventName}\" returned to inventory.",
                        ['type' => 'seedlings_returned', 'request_id' => (string) $reqId],
                        $actorId
                    );
                } catch (\Throwable $e) {
                    \Illuminate\Support\Facades\Log::warning('FCM seedling return notification failed: ' . $e->getMessage());
                }
            })->afterResponse();
        }

        return response()->json([
            'message' => "{$returned} unused seedlings returned to inventory.",
            'returned_quantity' => $returned,
            'request' => $plantationEventRequest->fresh()->load('plantingEvent.seedlingAllocations'),
        ]);
    }

    /**
     * menro / staff / admin — review a request.
     * On approval: automatically create a PlantingEvent from the request data.
     */
    public function review(Request $request, PlantationEventRequest $plantationEventRequest): JsonResponse
    {
        $validated = $request->validate([
            'status'               => 'required|in:approved,rejected,pending',
            'admin_notes'          => 'nullable|string|max:1000',
            // Optional event creation fields (used when approving)
            'restoration_site_id'  => 'nullable|exists:restoration_sites,id',
            'max_volunteers'       => 'nullable|integer|min:1',
            'scheduled_at'         => 'nullable|date',
        ]);

        if ($validated['status'] === 'pending' && $plantationEventRequest->plantingEvent?->seedlingAllocations()->where('dispatched_quantity', '>', 0)->exists()) {
            return response()->json(['message' => 'Cannot revert an event request to pending after seedlings have already been dispatched.'], 422);
        }

        $approvedDate = null;
        if ($validated['status'] === 'approved') {
            $approvedDate = Carbon::parse($validated['scheduled_at'] ?? $plantationEventRequest->preferred_date)->toDateString();
            if ($this->findDateConflict($approvedDate, $plantationEventRequest->id) !== null) {
                throw ValidationException::withMessages([
                    'preferred_date' => ["Cannot approve: {$approvedDate} is already taken by another approved event. Only one event can be accommodated per day."],
                ]);
            }
        }

        $old = $plantationEventRequest->only(['status', 'admin_notes']);

        $plantationEventRequest->update([
            'status'      => $validated['status'],
            'admin_notes' => $validated['admin_notes'] ?? null,
            'reviewed_by' => auth()->id(),
            'reviewed_at' => now(),
        ]);

        if ($validated['status'] === 'rejected' && $plantationEventRequest->plantingEvent) {
            $event = $plantationEventRequest->plantingEvent;
            if ($event->status !== 'cancelled') {
                DB::transaction(function () use ($event, $plantationEventRequest) {
                    $event->update(['status' => 'cancelled']);
                    app(EventSeedlingDispatchService::class)->returnUnused(
                        $event,
                        auth()->user(),
                        "Unused seedlings returned after request #{$plantationEventRequest->id} was rejected by MENRO.",
                    );
                });
            }
        }

        ActivityLog::record(
            'plantation_request.reviewed',
            $plantationEventRequest,
            $old,
            ['status' => $validated['status']]
        );

        // ── Auto-create PlantingEvent on approval ─────────────────────────────
        // Create if: status is approved AND no linked event exists yet
        $createdEvent = null;
        if ($validated['status'] === 'approved' && !$plantationEventRequest->fresh()->plantingEvent) {
            // Pick a site: use provided one, or fall back to first active site
            $siteId = $validated['restoration_site_id']
                ?? $plantationEventRequest->preferred_restoration_site_id
                ?? RestorationSite::where('status', 'active')->value('id')
                ?? RestorationSite::value('id');

            if ($siteId) {
                $scheduledAt = $validated['scheduled_at']
                    ?? $plantationEventRequest->preferred_date->toDateTimeString();

                $createdEvent = PlantingEvent::create([
                    'restoration_site_id' => $siteId,
                    'created_by'          => auth()->id(),
                    'name'                => $plantationEventRequest->event_name,
                    'description'         => trim(
                        ($plantationEventRequest->description ?? '') . "\n\n" .
                        "Organized by: {$plantationEventRequest->organization_name}. " .
                    "Seedlings requested: {$plantationEventRequest->seedlings_requested}. " .
                    ($plantationEventRequest->target_species ? 'Target species: ' . \App\Models\MangroveSpecies::whereIn('id', $plantationEventRequest->target_species)->pluck('local_name')->filter()->implode(', ') . '. ' : '') .
                    ($plantationEventRequest->purpose ?? '')
                    ),
                    'scheduled_at'        => $scheduledAt,
                    'location_name'       => $plantationEventRequest->preferred_location,
                    'max_volunteers'      => $validated['max_volunteers']
                                            ?? $plantationEventRequest->expected_participants,
                    'status'              => 'upcoming',
                    'is_from_request'     => true,
                    'source_request_id'   => $plantationEventRequest->id,
                ]);

                // Notify volunteers/field_workers about the new event
                $recipients = User::whereIn('role', ['volunteer', 'field_worker'])
                    ->where('is_active', true)->get();
                Notification::send($recipients, new NewPlantingEventNotification($createdEvent));

                // Store the forward reference on the request
                $plantationEventRequest->update(['planting_event_id' => $createdEvent->id]);

            }
        }

        $competingPendingIds = [];
        if ($validated['status'] === 'approved' && $approvedDate) {
            $competingPending = PlantationEventRequest::query()
                ->where('id', '!=', $plantationEventRequest->id)
                ->where('status', 'pending')
                ->whereDate('preferred_date', $approvedDate)
                ->get();

            foreach ($competingPending as $otherRequest) {
                if ($otherRequest->requester_id) {
                    $competingPendingIds[] = (int) $otherRequest->requester_id;
                }
                try {
                    $requesterUser = $otherRequest->requester_id ? User::find($otherRequest->requester_id) : null;
                    if ($requesterUser) {
                        $requesterUser->notify(new EventRequestDateTakenNotification($otherRequest, $approvedDate));
                    } elseif ($otherRequest->contact_email) {
                        Notification::route('mail', $otherRequest->contact_email)
                            ->notify(new EventRequestDateTakenNotification($otherRequest, $approvedDate));
                    }
                } catch (\Throwable $e) {
                    \Illuminate\Support\Facades\Log::warning('Competing event request date-taken notification failed: ' . $e->getMessage());
                }
            }
        }

        // Notify colleagues about the review decision
        $colleagues = User::whereIn('role', ['menro', 'staff', 'admin'])
            ->where('is_active', true)
            ->where('id', '!=', auth()->id())
            ->get();
        Notification::send($colleagues, new EventRequestReviewedNotification($plantationEventRequest->fresh()));

        // Notify the requesting organization via email (approved or rejected only)
        if (in_array($validated['status'], ['approved', 'rejected'])) {
            $freshRequest = $plantationEventRequest->fresh();
            Notification::route('mail', $freshRequest->contact_email)
                ->notify(new EventRequestStatusNotification($freshRequest));
        }

        // FCM push to colleagues — after HTTP response
        $reqId = $plantationEventRequest->id;
        $reqOrgName = $plantationEventRequest->organization_name;
        $reqEventName = $plantationEventRequest->event_name;
        $reqStatus = $validated['status'];
        $reviewerId = auth()->id();
        $reviewerName = auth()->user()->name;
        dispatch(function () use ($reqId, $reqOrgName, $reqEventName, $reqStatus, $reviewerId, $reviewerName, $competingPendingIds, $approvedDate) {
            try {
                $fcm = app(\App\Services\FcmService::class);
                $tokens = \App\Models\User::whereIn('role', ['menro', 'staff', 'admin'])
                    ->where('id', '!=', $reviewerId)
                    ->whereNotNull('fcm_token')
                    ->pluck('fcm_token')
                    ->toArray();
                if (! empty($tokens)) {
                    $statusLabel = ucfirst($reqStatus);
                    $fcm->sendToMultiple(
                        $tokens,
                        "Event Request {$statusLabel}",
                        "'{$reqOrgName}' request was {$reqStatus} by {$reviewerName}.",
                        ['type' => 'event_request_reviewed', 'request_id' => (string) $reqId]
                    );
                }
                if ($approvedDate && ! empty($competingPendingIds)) {
                    $formattedDate = Carbon::parse($approvedDate)->format('M j, Y');
                    foreach (array_unique($competingPendingIds) as $otherUserId) {
                        $fcm->notifyUserId(
                            $otherUserId,
                            'Preferred Date Already Taken',
                            "The preferred date ({$formattedDate}) for your event request was already taken by another approved event. Please choose another date.",
                            ['type' => 'event_request_date_taken', 'preferred_date' => $approvedDate]
                        );
                    }
                }
            } catch (\Throwable $e) {
                \Illuminate\Support\Facades\Log::warning('FCM event request reviewed notification failed: ' . $e->getMessage());
            }
        })->afterResponse();

        return response()->json([
            'message'       => "Request {$validated['status']}." . ($createdEvent ? ' Event created and listed.' : ''),
            'request'       => $plantationEventRequest->fresh(['reviewer:id,name']),
            'created_event' => $createdEvent,
        ]);
    }

    /** menro / staff / admin — delete a request. */
    public function destroy(PlantationEventRequest $plantationEventRequest): JsonResponse
    {
        if ($event = $plantationEventRequest->plantingEvent) {
            app(EventSeedlingDispatchService::class)->returnUnused(
                $event,
                auth()->user() ?? User::whereIn('role', ['admin', 'menro'])->first(),
                "Unused seedlings returned before deletion of request #{$plantationEventRequest->id}.",
            );
        }
        $plantationEventRequest->delete();
        return response()->json(['message' => 'Request deleted.']);
    }

    /** Public — pending count for badge. */
    public function pendingCount(): JsonResponse
    {
        self::cancelExpiredPending();

        return response()->json(['count' => PlantationEventRequest::pending()->count()]);
    }

    /** Authenticated participant may edit their own pending request. */
    public function update(Request $request, PlantationEventRequest $plantationEventRequest): JsonResponse
    {
        $this->authorizeOwner($request, $plantationEventRequest);
        if ($plantationEventRequest->status !== 'pending') return response()->json(['message' => 'Only pending requests can be edited.'], 422);
        $validated = $request->validate([
            'organization_name' => 'required|string|max:255',
            'contact_person' => 'required|string|max:255',
            'contact_address' => 'required|string|max:500',
            'contact_email' => 'required|email|max:255',
            'contact_phone' => 'required|string|max:30',
            'event_name' => 'required|string|max:255',
            'description' => 'nullable|string|max:2000',
            'preferred_date' => 'required|date|after_or_equal:today',
            'preferred_location' => 'nullable|string|max:255',
            'preferred_restoration_site_id' => 'required|exists:restoration_sites,id',
            'seedling_quantities' => 'required|array|min:1',
            'seedling_quantities.*' => 'required|integer|min:1|max:1000000',
            'expected_participants' => 'required|integer|min:1|max:500',
            'purpose' => 'nullable|string|max:2000',
        ]);
        $preferredDate = Carbon::parse($validated['preferred_date'])->toDateString();
        if ($this->findDateConflict($preferredDate) !== null) {
            throw ValidationException::withMessages([
                'preferred_date' => ['This preferred date is already unavailable because another event has been approved. Please choose another date.'],
            ]);
        }

        $quantities = $this->validateSeedlingQuantities(
            $validated['seedling_quantities'],
            (int) $validated['preferred_restoration_site_id'],
        );
        $validated['seedling_quantities'] = $quantities;
        $validated['target_species'] = array_map('intval', array_keys($quantities));
        $validated['seedlings_requested'] = array_sum($quantities);
        $plantationEventRequest->update($validated);
        $reviewers = User::whereIn('role', ['menro', 'staff', 'admin'])->where('is_active', true)->get();
        Notification::send($reviewers, new EventRequestSubmittedNotification($plantationEventRequest->fresh(), true));

        // FCM push — after HTTP response
        $reqId = $plantationEventRequest->id;
        $orgName = $plantationEventRequest->organization_name;
        $eventName = $plantationEventRequest->event_name;
        dispatch(function () use ($reqId, $orgName, $eventName) {
            try {
                $tokens = \App\Models\User::whereIn('role', ['menro', 'staff', 'admin'])
                    ->whereNotNull('fcm_token')
                    ->pluck('fcm_token')
                    ->toArray();
                if (! empty($tokens)) {
                    app(\App\Services\FcmService::class)->sendToMultiple(
                        $tokens,
                        'Event Request Updated',
                        "{$orgName} updated their request for '{$eventName}'.",
                        ['type' => 'event_request_updated', 'request_id' => (string) $reqId]
                    );
                }
            } catch (\Throwable $e) {
                \Illuminate\Support\Facades\Log::warning('FCM event request updated notification failed: ' . $e->getMessage());
            }
        })->afterResponse();

        return response()->json(['message' => 'Request updated and MENRO has been notified.', 'request' => $plantationEventRequest->fresh()]);
    }

    public function cancelMine(Request $request, PlantationEventRequest $plantationEventRequest): JsonResponse
    {
        $this->authorizeOwner($request, $plantationEventRequest);
        $user = $request->user();
        if (!in_array($plantationEventRequest->status, ['pending', 'approved'], true)) return response()->json(['message' => 'This request can no longer be cancelled.'], 422);
        if ($plantationEventRequest->preferred_date->lte(now()->addDays(2)->startOfDay())) return response()->json(['message' => 'Requests can only be cancelled at least 2 days before the scheduled date.'], 422);

        if ($plantationEventRequest->status === 'pending') {
            $plantationEventRequest->delete();
        } else {
            $event = $plantationEventRequest->plantingEvent;
            if (!$event) return response()->json(['message' => 'The approved event could not be found.'], 404);
            if ($event->status !== 'cancelled') {
                DB::transaction(function () use ($event, $plantationEventRequest, $user) {
                    $event->update(['status' => 'cancelled']);
                    app(EventSeedlingDispatchService::class)->returnUnused(
                        $event,
                        $user,
                        "Unused seedlings returned after cancellation of request #{$plantationEventRequest->id}.",
                    );
                });
                $recipients = User::whereIn('id', \App\Models\EventRegistration::where('planting_event_id', $event->id)->whereNotNull('user_id')->pluck('user_id'))->get();
                Notification::send($recipients, new \App\Notifications\EventCancelledNotification($event));
                $note = trim(($plantationEventRequest->admin_notes ? $plantationEventRequest->admin_notes . "\n" : '') . 'Cancelled by the requesting participant on ' . now()->toDateString() . '.');
                $plantationEventRequest->update(['admin_notes' => $note]);
                $reviewers = User::whereIn('role', ['menro', 'staff', 'admin'])->where('is_active', true)->get();
                Notification::send($reviewers, new \App\Notifications\EventRequestCancelledNotification($plantationEventRequest->fresh(), $event));

                // FCM push — after HTTP response
                $reqId = $plantationEventRequest->id;
                $orgName = $plantationEventRequest->organization_name;
                $evName = $event->name;
                dispatch(function () use ($reqId, $orgName, $evName) {
                    try {
                        $tokens = \App\Models\User::whereIn('role', ['menro', 'staff', 'admin'])
                            ->whereNotNull('fcm_token')
                            ->pluck('fcm_token')
                            ->toArray();
                        if (! empty($tokens)) {
                            app(\App\Services\FcmService::class)->sendToMultiple(
                                $tokens,
                                'Event Request Cancelled',
                                "{$orgName} cancelled their request for '{$evName}'.",
                                ['type' => 'event_request_cancelled', 'request_id' => (string) $reqId]
                            );
                        }
                    } catch (\Throwable $e) {
                        \Illuminate\Support\Facades\Log::warning('FCM event request cancelled notification failed: ' . $e->getMessage());
                    }
                })->afterResponse();
            }
        }
        return response()->json(['message' => 'Event request cancelled.']);
    }

    private function authorizeOwner(Request $request, PlantationEventRequest $eventRequest): void
    {
        $user = $request->user();
        if (!$user || ($eventRequest->requester_id !== $user->id && strcasecmp($eventRequest->contact_email, $user->email) !== 0)) abort(403);
    }

    /** Authenticated — return the current user's own event requests. */
    public function mine(Request $request): JsonResponse
    {
        $user = $request->user();
        $requests = PlantationEventRequest::with(['reviewer:id,name', 'preferredSite:id,name', 'plantingEvent:id,name,scheduled_at,status'])
            ->where(fn($q) => $q->where('requester_id', $user->id)->orWhere('contact_email', $user->email))
            ->orderByDesc('created_at')
            ->get();

        return response()->json($requests);
    }

    /** Public — list upcoming dates that already have an approved/scheduled event. */
    public function unavailableDates(): JsonResponse
    {
        $today = now()->toDateString();
        $taken = [];

        $approvedRequests = PlantationEventRequest::query()
            ->where('status', 'approved')
            ->whereDate('preferred_date', '>=', $today)
            ->whereDoesntHave('plantingEvent', fn ($q) => $q->where('status', 'cancelled'))
            ->get(['preferred_date', 'event_name']);

        foreach ($approvedRequests as $req) {
            $date = $req->preferred_date->toDateString();
            $taken[$date] ??= $req->event_name;
        }

        $scheduledEvents = PlantingEvent::query()
            ->where('status', '!=', 'cancelled')
            ->whereDate('scheduled_at', '>=', $today)
            ->get(['scheduled_at', 'name']);

        foreach ($scheduledEvents as $event) {
            $date = $event->scheduled_at->toDateString();
            $taken[$date] ??= $event->name;
        }

        ksort($taken);

        return response()->json([
            'dates' => array_keys($taken),
            'taken_events' => collect($taken)->map(fn ($eventName, $date) => [
                'date' => $date,
                'event_name' => $eventName,
            ])->values(),
        ]);
    }

    private function findDateConflict(string $date, ?int $ignoreRequestId = null): ?string
    {
        $approvedRequest = PlantationEventRequest::query()
            ->where('status', 'approved')
            ->whereDate('preferred_date', $date)
            ->when($ignoreRequestId !== null, fn ($q) => $q->where('id', '!=', $ignoreRequestId))
            ->whereDoesntHave('plantingEvent', fn ($q) => $q->where('status', 'cancelled'))
            ->first();

        if ($approvedRequest) {
            return $approvedRequest->event_name;
        }

        $scheduledEvent = PlantingEvent::query()
            ->where('status', '!=', 'cancelled')
            ->whereDate('scheduled_at', $date)
            ->when($ignoreRequestId !== null, fn ($q) => $q->where(function ($sub) use ($ignoreRequestId) {
                $sub->whereNull('source_request_id')
                    ->orWhere('source_request_id', '!=', $ignoreRequestId);
            }))
            ->first();

        return $scheduledEvent?->name;
    }
}
