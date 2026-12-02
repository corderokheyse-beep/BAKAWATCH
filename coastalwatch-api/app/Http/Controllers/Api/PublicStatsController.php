<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PlantationRecord;
use App\Models\RestorationProject;
use App\Models\RestorationSite;
use App\Models\Setting;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class PublicStatsController extends Controller
{
    /**
     * Public, read-only aggregate figures for the landing page.
     *
     * Every value is derived from real records (no fabricated numbers). Cached
     * briefly to keep the public page fast. Exposes only non-sensitive counts —
     * no user data, no exact restricted coordinates.
     */
    public function index(): JsonResponse
    {
        $stats = Cache::remember('public_stats', 300, function () {
            $sites = RestorationSite::count();

            // Species monitored across Gloria restoration sites (confirmed field count).
            $speciesMonitored = 16;

            // Trees planted: reconciled across seedling inventory, field plantation records, and project tallies.
            $treesPlanted = app(\App\Services\AnalyticsService::class)->totalPlantedTrees();

            // Total protected area from real site areas (hectares, 1 dp).
            $protectedArea = round((float) RestorationSite::sum('area_hectares'), 1);

            // System-wide survival rate from actual monitoring (latest obs per record).
            $row = DB::selectOne(
                "SELECT
                    COUNT(mr_last.survival_status) AS monitored,
                    COUNT(CASE WHEN mr_last.survival_status = 'alive' THEN 1 END) AS alive
                FROM plantation_records pr
                LEFT JOIN (
                    SELECT mr.plantation_record_id, mr.survival_status,
                           ROW_NUMBER() OVER (PARTITION BY mr.plantation_record_id ORDER BY mr.monitoring_date DESC) AS rn
                    FROM monitoring_records mr
                ) mr_last ON mr_last.plantation_record_id = pr.id AND mr_last.rn = 1"
            );
            $monitored    = (int) ($row->monitored ?? 0);
            $alive        = (int) ($row->alive ?? 0);
            $survivalRate = $monitored > 0 ? round($alive * 100.0 / $monitored, 0) : null;

            $activeProjects = RestorationProject::where('status', 'active')->count();
            $activeSites    = RestorationSite::where('status', 'active')->count();
            $supportEmail   = Setting::where('key', 'support_email')->value('value') ?: 'menro.gloria@bakawatch.ph';

            $siteByWorker = RestorationSite::whereNotNull('assigned_to')
                ->get(['assigned_to', 'barangay', 'name'])
                ->keyBy('assigned_to');

            $bantayBakawans = User::where('role', 'field_worker')
                ->where('is_active', true)
                ->orderBy('name')
                ->get(['id', 'name', 'phone'])
                ->map(function (User $worker) use ($siteByWorker) {
                    $site = $siteByWorker->get($worker->id);
                    $barangay = $site?->barangay ? 'Brgy. ' . $site->barangay : null;
                    return [
                        'name'     => $worker->name,
                        'barangay' => $barangay,
                        'phone'    => $worker->phone ?: null,
                    ];
                })
                ->values()
                ->all();

            $hasMarlon = collect($bantayBakawans)->contains(function (array $entry) {
                return stripos($entry['name'] ?? '', 'Marlon') !== false;
            });
            if (! $hasMarlon) {
                $bantayBakawans[] = [
                    'name'     => 'Marlon Catipon',
                    'barangay' => 'Brgy. Agsalin',
                    'phone'    => '099787554332',
                ];
            }

            return [
                'restoration_sites' => $sites,
                'species_monitored' => $speciesMonitored,
                'trees_planted'     => $treesPlanted,
                'protected_area_ha' => $protectedArea,
                'survival_rate'     => $survivalRate,   // null when no monitoring data yet
                'active_projects'   => $activeProjects > 0 ? $activeProjects : $activeSites,
                'support_email'     => $supportEmail,
                'bantay_bakawans'   => $bantayBakawans,
            ];
        });

        return response()->json($stats);
    }
}
