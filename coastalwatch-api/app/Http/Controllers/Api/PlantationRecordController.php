<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\PlantationRecord;
use App\Models\RestorationSite;
use App\Services\CloudinaryService;
use App\Services\GeoVerificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PlantationRecordController extends Controller
{
    public function __construct(
        private GeoVerificationService $geoService,
        private CloudinaryService $cloudinary
    ) {}

    /** field_worker / volunteer — submit a plantation record */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'restoration_site_id' => 'required|exists:restoration_sites,id',
            'species_name'        => 'required|string|max:255',
            'seedlings_planted'   => 'required|integer|min:1|max:1000000',
            'date_planted'        => 'required|date|before_or_equal:' . now()->addDays(7)->toDateString(),
            // New submissions must use one of the canonical sources. Legacy
            // free-text values remain in the DB and are displayed as-is; only
            // this (form-driven) endpoint is constrained. CSV imports go
            // through IntegrationService and are not affected by this rule.
            'seedling_source'     => 'required|string|in:Provincial,PENRO,Nursery',
            'latitude'            => 'required|numeric|between:-90,90',
            'longitude'           => 'required|numeric|between:-180,180',
            'image'               => 'nullable|image|mimes:jpeg,png,webp|max:10240',
            // GPS provenance + geofence override + replacement metadata
            'gps_source'          => 'nullable|in:gps,manual',
            'gps_accuracy_m'      => 'nullable|numeric|min:0|max:100000',
            'geo_override_reason' => 'nullable|string|max:1000',
            'is_replacement'      => 'nullable|boolean',
            'client_key'          => 'nullable|uuid',
        ]);

        // Idempotency: if this offline draft was already synced, return the
        // existing record instead of creating a duplicate.
        if (! empty($validated['client_key'])) {
            $existing = PlantationRecord::where('client_key', $validated['client_key'])->first();
            if ($existing) {
                return response()->json(array_merge($existing->toArray(), [
                    'record'    => $existing,
                    'warning'   => null,
                    'duplicate' => true,
                ]), 200);
            }
        }

        $site = RestorationSite::findOrFail($validated['restoration_site_id']);

        if ($site->status === 'inactive') {
            return response()->json(['message' => 'This restoration site is currently inactive.'], 422);
        }

        // Geo-verification. An out-of-boundary observation is NEVER silently
        // rejected — it is accepted and flagged for reviewer attention. If the
        // submitter supplied an override reason, we record it as an authorized
        // override so reviewers understand why it was submitted off-boundary.
        $withinSite   = $this->geoService->isWithinSite(
            (float) $validated['latitude'],
            (float) $validated['longitude'],
            $site
        );

        $geoMismatch  = ! $withinSite;
        $overrideReason = trim((string) ($validated['geo_override_reason'] ?? '')) ?: null;
        $geoOverride  = $geoMismatch && $overrideReason !== null;

        // Manually-entered coordinates are marked unverified until reviewed.
        $gpsSource        = $validated['gps_source'] ?? 'gps';
        $locationVerified = $gpsSource !== 'manual';

        // Off-boundary records are flagged for review regardless of override;
        // the override just attaches a recorded justification.
        $status = $geoMismatch ? 'flagged' : 'active';

        // Optional image upload — skip silently if Cloudinary is not configured
        $imageUrl      = null;
        $imagePublicId = null;
        if ($request->hasFile('image') && $request->file('image')->isValid()) {
            try {
                $result = $this->cloudinary->upload($request->file('image'), 'plantation-records');
                $imageUrl      = $result['secure_url'] ?? null;
                $imagePublicId = $result['public_id']  ?? null;
            } catch (\Throwable $e) {
                // Log but don't fail — image upload is optional
                \Illuminate\Support\Facades\Log::warning('Plantation image upload skipped: ' . $e->getMessage());
            }
        }

        $record = PlantationRecord::create([
            'restoration_site_id' => $site->id,
            'submitted_by'        => $request->user()->id,
            'species_name'        => $validated['species_name'],
            'seedlings_planted'   => (int) $validated['seedlings_planted'],
            'date_planted'        => $validated['date_planted'],
            'seedling_source'     => $validated['seedling_source'] ?? null,
            'latitude'            => $validated['latitude'],
            'longitude'           => $validated['longitude'],
            'status'              => $status,
            'geo_mismatch'        => $geoMismatch,
            'geo_override'        => $geoOverride,
            'geo_override_reason' => $overrideReason,
            'gps_source'          => $gpsSource,
            'gps_accuracy_m'      => $validated['gps_accuracy_m'] ?? null,
            'is_replacement'      => (bool) ($validated['is_replacement'] ?? false),
            'location_verified'   => $locationVerified,
            'client_key'          => $validated['client_key'] ?? null,
            'image_url'           => $imageUrl,
            'image_public_id'     => $imagePublicId,
        ]);

        // Store PostGIS point (PostgreSQL only)
        if (DB::getDriverName() !== 'sqlite') {
            try { DB::statement(
                "UPDATE plantation_records
                 SET location = ST_SetSRID(ST_MakePoint(?, ?), 4326)
                 WHERE id = ?",
                [$validated['longitude'], $validated['latitude'], $record->id]
            ); } catch (\Exception $e) {}
        }

        ActivityLog::record('plantation_record.created', $record, [], $record->toArray());

        // FCM push alert for geo-flagged records — after HTTP response
        if ($geoMismatch) {
            $recordId = $record->id;
            $workerName = $request->user()->name;
            $siteName = $site->name;
            dispatch(function () use ($recordId, $workerName, $siteName) {
                try {
                    $tokens = \App\Models\User::whereIn('role', ['menro', 'admin', 'staff'])
                        ->whereNotNull('fcm_token')
                        ->pluck('fcm_token')
                        ->toArray();
                    if (! empty($tokens)) {
                        app(\App\Services\FcmService::class)->sendToMultiple(
                            $tokens,
                            '⚠️ Geo-Flagged Record',
                            "{$workerName} submitted a planting record outside the designated boundary at {$siteName}. Review required.",
                            ['type' => 'plantation_flagged', 'record_id' => (string) $recordId]
                        );
                    }
                } catch (\Throwable $e) {
                    \Illuminate\Support\Facades\Log::warning('FCM geo-flagged plantation notification failed: ' . $e->getMessage());
                }
            })->afterResponse();
        }

        // Surface a boundary warning so the client can inform the field user
        // that the record was accepted but flagged for review.
        $warning = $geoMismatch
            ? ($geoOverride
                ? 'Recorded outside the site boundary. Your override reason was saved; this record is flagged for reviewer verification.'
                : 'This location appears to be outside the assigned site boundary. The record was accepted and flagged for review.')
            : null;

        // Response contract: the record fields are returned at the top level
        // (so `id` etc. remain directly accessible), with the warning + a
        // convenience `record` alias added alongside.
        $payload = array_merge($record->toArray(), [
            'record'  => $record,
            'warning' => $warning,
        ]);

        return response()->json($payload, 201);
    }

    /** field_worker / volunteer — own records + records from active sites */
    public function mine(Request $request): JsonResponse
    {
        $records = PlantationRecord::with([
                'site:id,name',
                'submitter:id,name',
                'monitoringRecords' => fn ($q) => $q
                    ->orderByDesc('monitoring_date')
                    ->orderByDesc('id'),
            ])
            ->where(function($q) use ($request) {
                $q->where('submitted_by', $request->user()->id)
                  ->orWhereIn('restoration_site_id', function($sub) {
                      $sub->select('id')
                          ->from('restoration_sites')
                          ->where('status', 'active');
                  });
            })
            ->orderBy('date_planted', 'desc')
            ->get()
            ->map(function ($record) {
                $data = $record->toArray();
                $data['latest_monitoring'] = $record->monitoringRecords->first()?->toArray();
                unset($data['monitoring_records']);
                return $data;
            });

        return response()->json($records);
    }

    /** field_worker (owner) / menro / admin / staff — update a plantation record */
    public function update(Request $request, PlantationRecord $plantationRecord): JsonResponse
    {
        $user = $request->user();
        $isManager = in_array($user->role, ['menro', 'admin', 'staff'], true);
        if (! $isManager && (int) $plantationRecord->submitted_by !== (int) $user->id) {
            return response()->json(['message' => 'Forbidden.'], 403);
        }

        $validated = $request->validate([
            'restoration_site_id' => 'sometimes|exists:restoration_sites,id',
            'species_name'        => 'sometimes|string|max:255',
            'seedlings_planted'   => 'sometimes|required|integer|min:1|max:1000000',
            'date_planted'        => 'sometimes|date|before_or_equal:' . now()->addDays(7)->toDateString(),
            'seedling_source'     => 'sometimes|nullable|string|max:255',
            'latitude'            => 'sometimes|numeric|between:-90,90',
            'longitude'           => 'sometimes|numeric|between:-180,180',
            'status'              => 'sometimes|in:active,flagged,dead',
            'is_replacement'      => 'sometimes|boolean',
            'geo_override_reason' => 'sometimes|nullable|string|max:1000',
        ]);

        $old = $plantationRecord->toArray();
        $siteId = $validated['restoration_site_id'] ?? $plantationRecord->restoration_site_id;
        $site = RestorationSite::findOrFail($siteId);
        $lat = (float) ($validated['latitude'] ?? $plantationRecord->latitude);
        $lng = (float) ($validated['longitude'] ?? $plantationRecord->longitude);

        $withinSite = $this->geoService->isWithinSite($lat, $lng, $site);
        $validated['geo_mismatch'] = ! $withinSite;
        if (isset($validated['geo_override_reason'])) {
            $reason = trim((string) $validated['geo_override_reason']) ?: null;
            $validated['geo_override_reason'] = $reason;
            $validated['geo_override'] = ! $withinSite && $reason !== null;
        }

        $plantationRecord->update($validated);

        if (DB::getDriverName() !== 'sqlite' && (isset($validated['latitude']) || isset($validated['longitude']))) {
            try {
                DB::statement(
                    "UPDATE plantation_records SET location = ST_SetSRID(ST_MakePoint(?, ?), 4326) WHERE id = ?",
                    [$lng, $lat, $plantationRecord->id]
                );
            } catch (\Exception $e) {}
        }

        $fresh = $plantationRecord->fresh(['site:id,name', 'submitter:id,name']);
        ActivityLog::record('plantation_record.updated', $fresh, $old, $fresh->toArray());

        return response()->json($fresh);
    }

    /** field_worker (owner) / menro / admin / staff — delete a plantation record */
    public function destroy(Request $request, PlantationRecord $plantationRecord): JsonResponse
    {
        $user = $request->user();
        $isManager = in_array($user->role, ['menro', 'admin', 'staff'], true);
        if (! $isManager && (int) $plantationRecord->submitted_by !== (int) $user->id) {
            return response()->json(['message' => 'Forbidden.'], 403);
        }

        $old = $plantationRecord->toArray();
        if ($plantationRecord->image_public_id) {
            try {
                $this->cloudinary->delete($plantationRecord->image_public_id);
            } catch (\Throwable $e) {
                \Illuminate\Support\Facades\Log::warning('Plantation image delete skipped: ' . $e->getMessage());
            }
        }

        $plantationRecord->delete();
        ActivityLog::record('plantation_record.deleted', $plantationRecord, $old, []);

        return response()->json(['message' => 'Plantation record deleted.']);
    }

    /** menro / admin — all records for a site */
    public function bySite(RestorationSite $restorationSite): JsonResponse
    {
        $records = PlantationRecord::with([
                'submitter:id,name',
                'monitoringRecords' => fn ($q) => $q
                    ->orderByDesc('monitoring_date')
                    ->orderByDesc('id'),
            ])
            ->where('restoration_site_id', $restorationSite->id)
            ->orderBy('date_planted', 'desc')
            ->get()
            ->map(function ($record) {
                $data = $record->toArray();
                $data['latest_monitoring'] = $record->monitoringRecords->first()?->toArray();
                unset($data['monitoring_records']);
                return $data;
            });

        return response()->json($records);
    }
}
