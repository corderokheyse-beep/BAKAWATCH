<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\MonitoringRecord;
use App\Models\PlantationRecord;
use App\Models\RestorationSite;
use App\Services\CloudinaryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class MonitoringRecordController extends Controller
{
    public function __construct(private CloudinaryService $cloudinary) {}

    /** field_worker — own submitted monitoring records */
    public function mine(Request $request): JsonResponse
    {
        $records = MonitoringRecord::with([
                'plantationRecord:id,species_name,restoration_site_id,date_planted,seedlings_planted',
                'submitter:id,name',
            ])
            ->where('submitted_by', $request->user()->id)
            ->orderBy('monitoring_date', 'desc')
            ->orderBy('id', 'desc')
            ->get();

        return response()->json($records);
    }

    /** field_worker — submit a monitoring record */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'plantation_record_id' => 'required|exists:plantation_records,id',
            'monitoring_date'      => 'required|date|before_or_equal:' . now()->addDays(7)->toDateString(),
            'height_cm'            => 'required|numeric|min:0',
            'diameter_cm'          => 'required|numeric|min:0',
            'survival_status'      => 'required|in:alive,dead',
            'survived_count'       => 'nullable|integer|min:0',
            'dead_count'           => 'nullable|integer|min:0',
            'growth_stage'         => 'required|in:seedling,sapling,juvenile,mature',
            'disease_observation'  => 'nullable|string',
            'latitude'             => 'required|numeric|between:-90,90',
            'longitude'            => 'required|numeric|between:-180,180',
            'client_key'           => 'nullable|uuid',
            'before_photo'         => 'nullable|file|mimetypes:image/jpeg,image/png,image/webp,image/heic,image/heif|max:10240',
        ]);

        // Idempotency: an offline draft re-synced with the same key returns the
        // existing record instead of creating a duplicate.
        if (! empty($validated['client_key'])) {
            $existing = MonitoringRecord::where('client_key', $validated['client_key'])->first();
            if ($existing) {
                return response()->json(array_merge($existing->toArray(), ['duplicate' => true]), 200);
            }
        }

        // Enforce baseline: surviving + dead cannot exceed initial seedlings planted.
        $plantation = PlantationRecord::findOrFail($validated['plantation_record_id']);
        $baseline   = max(1, (int) ($plantation->seedlings_planted ?? 1));
        $hasCounts  = array_key_exists('survived_count', $validated) || array_key_exists('dead_count', $validated);
        $survivedCount = $validated['survived_count'] ?? null;
        $deadCount     = $validated['dead_count'] ?? null;

        if ($hasCounts) {
            $survivedVal = (int) ($survivedCount ?? 0);
            $deadVal     = (int) ($deadCount ?? 0);
            if ($survivedVal + $deadVal > $baseline) {
                return response()->json([
                    'message' => "Surviving ({$survivedVal}) + dead ({$deadVal}) seedlings cannot exceed the initial {$baseline} seedlings planted.",
                    'errors'  => [
                        'survived_count' => ["Total monitored seedlings cannot exceed {$baseline} initial seedlings planted."],
                    ],
                ], 422);
            }
            if ($survivedCount !== null && $deadCount === null) {
                $deadCount = $baseline - $survivedVal;
            } elseif ($deadCount !== null && $survivedCount === null) {
                $survivedCount = $baseline - $deadVal;
            }
        }

        // Optional before-photo upload
        $beforePhotoUrl      = null;
        $beforePhotoPublicId = null;
        if ($request->hasFile('before_photo') && $request->file('before_photo')->isValid()) {
            try {
                $result = $this->cloudinary->upload($request->file('before_photo'), 'monitoring-records');
                $beforePhotoUrl      = $result['secure_url'] ?? null;
                $beforePhotoPublicId = $result['public_id']  ?? null;
            } catch (\Throwable $e) {
                \Illuminate\Support\Facades\Log::warning('Monitoring before_photo upload skipped: ' . $e->getMessage());
            }
        }

        $record = MonitoringRecord::create([
            'plantation_record_id' => $validated['plantation_record_id'],
            'submitted_by'         => $request->user()->id,
            'monitoring_date'      => $validated['monitoring_date'],
            'height_cm'            => $validated['height_cm'],
            'diameter_cm'          => $validated['diameter_cm'],
            'survival_status'      => $validated['survival_status'],
            'survived_count'       => $survivedCount,
            'dead_count'           => $deadCount,
            'growth_stage'         => $validated['growth_stage'],
            'disease_observation'  => $validated['disease_observation'] ?? null,
            'latitude'             => $validated['latitude'],
            'longitude'            => $validated['longitude'],
            'client_key'           => $validated['client_key'] ?? null,
            'before_photo_url'     => $beforePhotoUrl,
            'before_photo_public_id' => $beforePhotoPublicId,
        ]);

        // Store PostGIS point (skip on SQLite — test environment)
        if (DB::getDriverName() !== 'sqlite') {
            try { DB::statement(
                "UPDATE monitoring_records
                 SET location = ST_SetSRID(ST_MakePoint(?, ?), 4326)
                 WHERE id = ?",
                [$validated['longitude'], $validated['latitude'], $record->id]
            ); } catch (\Exception $e) {}
        }

        // If dead, set mortality_date on the plantation record
        if ($validated['survival_status'] === 'dead') {
            PlantationRecord::where('id', $validated['plantation_record_id'])
                ->update([
                    'mortality_date' => $validated['monitoring_date'],
                    'status'         => 'dead',
                ]);

            // FCM push alert for dead seedlings — after HTTP response
            $recordId = $record->id;
            $workerName = $request->user()->name;
            $plantationRecordId = $validated['plantation_record_id'];
            dispatch(function () use ($recordId, $workerName, $plantationRecordId) {
                try {
                    $plantationRecord = \App\Models\PlantationRecord::with('site:id,name')->find($plantationRecordId);
                    $siteName = $plantationRecord?->site?->name ?? 'unknown site';
                    $tokens = \App\Models\User::whereIn('role', ['menro', 'admin', 'staff'])
                        ->whereNotNull('fcm_token')
                        ->pluck('fcm_token')
                        ->toArray();
                    if (! empty($tokens)) {
                        app(\App\Services\FcmService::class)->sendToMultiple(
                            $tokens,
                            '⚠️ Seedling Mortality',
                            "{$workerName} reported a dead seedling at {$siteName}. Please review.",
                            ['type' => 'monitoring_alert', 'record_id' => (string) $recordId]
                        );
                    }
                } catch (\Throwable $e) {
                    \Illuminate\Support\Facades\Log::warning('FCM seedling mortality notification failed: ' . $e->getMessage());
                }
            })->afterResponse();
        }

        ActivityLog::record('monitoring_record.created', $record, [], $record->toArray());

        return response()->json($record, 201);
    }

    /** menro / admin — all monitoring records for a site */
    public function bySite(RestorationSite $restorationSite): JsonResponse
    {
        $records = MonitoringRecord::with([
                'plantationRecord:id,species_name,restoration_site_id,date_planted,seedlings_planted',
                'submitter:id,name',
            ])
            ->whereHas('plantationRecord', fn($q) =>
                $q->where('restoration_site_id', $restorationSite->id)
            )
            ->orderBy('monitoring_date', 'desc')
            ->orderBy('id', 'desc')
            ->get();

        return response()->json($records);
    }
}
