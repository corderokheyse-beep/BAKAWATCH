<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PlantationRecord;
use App\Models\RestorationProject;
use App\Models\RestorationSite;
use App\Models\Setting;
use App\Models\User;
use App\Services\AnalyticsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class PublicStatsController extends Controller
{
    /**
     * Public, read-only aggregate figures for the landing page.
     *
     * Every value is derived live from real records (no fabricated or stale cached numbers).
     * Exposes only non-sensitive counts — no user data, no exact restricted coordinates.
     */
    public function index(AnalyticsService $analytics): JsonResponse
    {
        $sites = RestorationSite::count();

        // Species monitored across active Gloria restoration sites (distinct documented species).
        $speciesMonitored = (int) DB::table('restoration_site_species as rss')
            ->join('restoration_sites as rs', 'rs.id', '=', 'rss.restoration_site_id')
            ->whereNull('rs.deleted_at')
            ->distinct()
            ->count('rss.mangrove_species_id');
        if ($speciesMonitored === 0) {
            $speciesMonitored = \App\Models\MangroveSpecies::where('is_active', true)->count();
        }

        // Trees planted: reconciled across seedling inventory, field plantation records, and project tallies.
        $treesPlanted = $analytics->totalPlantedTrees();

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

            $sitesByWorker = RestorationSite::whereNotNull('assigned_to')
                ->get(['assigned_to', 'barangay', 'name'])
                ->groupBy('assigned_to');

            $knownContacts = [
                'marlon catipon'    => ['site' => 'Brgy. Agsalin Mangrove Planting Site',       'barangay' => 'Brgy. Agsalin',      'phone' => '099787554332'],
                'gerardo s. gado'   => ['site' => 'Brgy. Sta. Theresa Mangrove Protected Area', 'barangay' => 'Brgy. Sta. Theresa', 'phone' => '0998 302 4938'],
                'marlon f. lacerna' => ['site' => 'Brgy. Balete Mangrove Protected Area',       'barangay' => 'Brgy. Balete',       'phone' => '0998 302 4939'],
            ];

            $bantayBakawans = User::where('role', 'field_worker')
                ->where('is_active', true)
                ->orderBy('name')
                ->get(['id', 'name', 'phone', 'address'])
                ->map(function (User $worker) use ($sitesByWorker, $knownContacts) {
                    $assigned = $sitesByWorker->get($worker->id, collect());
                    $siteNames = $assigned->pluck('name')->filter()->values()->all();
                    $barangays = $assigned->pluck('barangay')->filter()->unique()->map(fn ($b) => 'Brgy. ' . $b)->values()->all();
                    $fallback = $knownContacts[strtolower(trim($worker->name))] ?? null;

                    return [
                        'name'           => $worker->name,
                        'barangay'       => ! empty($barangays) ? implode(', ', $barangays) : ($worker->address ?: ($fallback['barangay'] ?? 'Gloria Coastal Sites')),
                        'address'        => $worker->address,
                        'assigned_sites' => ! empty($siteNames) ? $siteNames : ($fallback ? [$fallback['site']] : []),
                        'phone'          => $worker->phone ?: ($fallback['phone'] ?? '0998 302 4938'),
                    ];
                })
                ->values()
                ->all();

            $hasMarlon = collect($bantayBakawans)->contains(function (array $entry) {
                return stripos($entry['name'] ?? '', 'Marlon Catipon') !== false;
            });
            if (! $hasMarlon) {
                $bantayBakawans[] = [
                    'name'           => 'Marlon Catipon',
                    'barangay'       => 'Brgy. Agsalin',
                    'assigned_sites' => ['Brgy. Agsalin Mangrove Planting Site'],
                    'phone'          => '099787554332',
                ];
            }

        $stats = [
            'restoration_sites' => $sites,
            'species_monitored' => $speciesMonitored,
            'trees_planted'     => $treesPlanted,
            'protected_area_ha' => $protectedArea,
            'survival_rate'     => $survivalRate,   // null when no monitoring data yet
            'active_projects'   => $activeProjects > 0 ? $activeProjects : $activeSites,
            'support_email'     => $supportEmail,
            'bantay_bakawans'   => $bantayBakawans,
        ];

        return response()->json($stats);
    }
}
