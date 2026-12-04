<?php

namespace App\Services;

use App\Models\RestorationSite;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class AnalyticsService
{
    /**
     * Transparent, configurable survival-rate calculation for a site.
     *
     * The result exposes the numerator, denominator, formula, monitoring
     * coverage, and methodology version so every figure is traceable back to
     * the rules (config/monitoring.php) in force when it was computed.
     *
     * Alive/dead are determined from the LATEST monitoring observation per
     * plantation record (not "any alive ever"). Records with no observation in
     * the period are handled per the configured `unmonitored_treatment` rule so
     * that missing observations are not silently treated as deaths.
     */
    public function survivalRate(int $siteId): array
    {
        $cfg                  = config('monitoring.survival');
        $unmonitoredTreatment = $cfg['unmonitored_treatment'] ?? 'exclude';

        // Latest observation per plantation record, plus eligibility flag.
        // is_replacement is read defensively (column may not exist yet on older
        // installations) so this keeps working before the replacement migration.
        $hasReplacementCol = $this->columnExists('plantation_records', 'is_replacement');
        $replacementExpr   = $hasReplacementCol ? 'pr.is_replacement' : 'FALSE';
        $hasSeedlingsCol   = $this->columnExists('plantation_records', 'seedlings_planted');
        $baselineExpr      = $hasSeedlingsCol ? 'COALESCE(pr.seedlings_planted, 1)' : '1';
        $hasCountsCols     = $this->columnExists('monitoring_records', 'survived_count')
            && $this->columnExists('monitoring_records', 'dead_count');
        $mrSelect          = $hasCountsCols
            ? 'mr.plantation_record_id, mr.survival_status, mr.survived_count, mr.dead_count'
            : 'mr.plantation_record_id, mr.survival_status, NULL AS survived_count, NULL AS dead_count';

        $aliveExpr = "CASE
            WHEN mr_last.survived_count IS NOT NULL OR mr_last.dead_count IS NOT NULL
                THEN CASE
                    WHEN COALESCE(mr_last.survived_count, 0) <= 0 THEN 0
                    WHEN COALESCE(mr_last.survived_count, 0) >= {$baselineExpr} THEN {$baselineExpr}
                    ELSE COALESCE(mr_last.survived_count, 0)
                END
            WHEN mr_last.survival_status = 'alive' THEN {$baselineExpr}
            ELSE 0
        END";
        $deadExpr = "CASE
            WHEN mr_last.survived_count IS NOT NULL OR mr_last.dead_count IS NOT NULL
                THEN CASE
                    WHEN COALESCE(mr_last.dead_count, 0) <= 0 THEN 0
                    WHEN COALESCE(mr_last.dead_count, 0) >= {$baselineExpr} THEN {$baselineExpr}
                    ELSE COALESCE(mr_last.dead_count, 0)
                END
            WHEN mr_last.survival_status = 'dead' THEN {$baselineExpr}
            ELSE 0
        END";

        $row = DB::selectOne(
            "SELECT
                COUNT(*) AS record_count,
                COALESCE(SUM({$baselineExpr}), 0) AS total_records,
                COALESCE(SUM(CASE WHEN mr_last.survival_status IS NOT NULL THEN {$baselineExpr} ELSE 0 END), 0) AS monitored,
                COALESCE(SUM({$aliveExpr}), 0) AS alive_count,
                COALESCE(SUM({$deadExpr}), 0) AS dead_count,
                COALESCE(SUM(CASE WHEN {$replacementExpr} IS TRUE THEN {$baselineExpr} ELSE 0 END), 0) AS replacement_count
            FROM plantation_records pr
            LEFT JOIN (
                SELECT {$mrSelect},
                       ROW_NUMBER() OVER (PARTITION BY mr.plantation_record_id ORDER BY mr.monitoring_date DESC, mr.id DESC) AS rn
                FROM monitoring_records mr
            ) mr_last ON mr_last.plantation_record_id = pr.id AND mr_last.rn = 1
            WHERE pr.restoration_site_id = ?",
            [$siteId]
        );

        $totalRecords     = (int) ($row->total_records ?? 0);
        $monitored        = (int) ($row->monitored ?? 0);
        $aliveCount       = (int) ($row->alive_count ?? 0);
        $deadObserved     = (int) ($row->dead_count ?? 0);
        $replacementCount = (int) ($row->replacement_count ?? 0);
        $unmonitored      = max($totalRecords - $monitored, 0);

        // Denominator: eligible originally-planted seedlings.
        // Optionally exclude replacements from the ORIGINAL cohort.
        $includeReplacements = (bool) ($cfg['include_replacements_in_denominator'] ?? false);
        $denominator = $totalRecords;
        if (! $includeReplacements) {
            $denominator = max($totalRecords - $replacementCount, 0);
        }

        // Dead count depends on how unmonitored records are treated.
        $deadCount = $deadObserved;
        if ($unmonitoredTreatment === 'count_as_dead') {
            $deadCount += $unmonitored;
        }

        $numerator     = $aliveCount;
        $rate          = $denominator > 0 ? round($numerator * 100.0 / $denominator, 2) : 0.0;
        $mortalityRate = $denominator > 0 ? round($deadCount * 100.0 / $denominator, 2) : 0.0;
        $coverage      = $denominator > 0 ? round($monitored * 100.0 / $denominator, 2) : 0.0;

        return [
            // Backward-compatible keys (consumed by existing frontend/report code)
            'total'             => $totalRecords,
            'initial_seedlings' => $totalRecords,
            'alive_count'       => $aliveCount,
            'dead_count'        => $deadCount,
            'survival_rate'     => $denominator > 0 ? $rate : null,
            'mortality_rate'    => $denominator > 0 ? $mortalityRate : null,

            // Transparency / methodology fields
            'numerator'            => $numerator,
            'denominator'          => $denominator,
            'monitored_count'      => $monitored,
            'unmonitored_count'    => $unmonitored,
            'replacement_count'    => $replacementCount,
            'coverage_percent'     => $coverage,
            'formula'              => $cfg['formula'] ?? null,
            'denominator_basis'    => $cfg['denominator_basis'] ?? 'planted_records',
            'includes_replacements'=> $includeReplacements,
            'unmonitored_treatment'=> $unmonitoredTreatment,
            'methodology_version'  => $cfg['methodology_version'] ?? 'unversioned',
            'is_official'          => false, // configurable default, not MENRO/DENR-confirmed
        ];
    }

    /**
     * Batch-compute plantation_count and survival_rate keyed by restoration_site_id
     * in a single query (used by RestorationSiteController@index to avoid N+1).
     *
     * @return array<int, array{plantation_count: int, survival_rate: float|null}>
     */
    public function survivalSummaryBySite(): array
    {
        $cfg                 = config('monitoring.survival');
        $includeReplacements = (bool) ($cfg['include_replacements_in_denominator'] ?? false);
        $hasReplacementCol   = $this->columnExists('plantation_records', 'is_replacement');
        $replacementExpr     = $hasReplacementCol ? 'pr.is_replacement' : 'FALSE';
        $hasSeedlingsCol     = $this->columnExists('plantation_records', 'seedlings_planted');
        $baselineExpr        = $hasSeedlingsCol ? 'COALESCE(pr.seedlings_planted, 1)' : '1';
        $hasCountsCols       = $this->columnExists('monitoring_records', 'survived_count')
            && $this->columnExists('monitoring_records', 'dead_count');
        $mrSelect            = $hasCountsCols
            ? 'mr.plantation_record_id, mr.survival_status, mr.survived_count, mr.dead_count'
            : 'mr.plantation_record_id, mr.survival_status, NULL AS survived_count, NULL AS dead_count';

        $aliveExpr = "CASE
            WHEN mr_last.survived_count IS NOT NULL OR mr_last.dead_count IS NOT NULL
                THEN CASE
                    WHEN COALESCE(mr_last.survived_count, 0) <= 0 THEN 0
                    WHEN COALESCE(mr_last.survived_count, 0) >= {$baselineExpr} THEN {$baselineExpr}
                    ELSE COALESCE(mr_last.survived_count, 0)
                END
            WHEN mr_last.survival_status = 'alive' THEN {$baselineExpr}
            ELSE 0
        END";

        $rows = DB::select(
            "SELECT
                pr.restoration_site_id,
                COALESCE(SUM({$baselineExpr}), 0) AS total_records,
                COALESCE(SUM({$aliveExpr}), 0) AS alive_count,
                COALESCE(SUM(CASE WHEN {$replacementExpr} IS TRUE THEN {$baselineExpr} ELSE 0 END), 0) AS replacement_count
            FROM plantation_records pr
            LEFT JOIN (
                SELECT {$mrSelect},
                       ROW_NUMBER() OVER (PARTITION BY mr.plantation_record_id ORDER BY mr.monitoring_date DESC, mr.id DESC) AS rn
                FROM monitoring_records mr
            ) mr_last ON mr_last.plantation_record_id = pr.id AND mr_last.rn = 1
            GROUP BY pr.restoration_site_id"
        );

        $map = [];
        foreach ($rows as $row) {
            $siteId           = (int) $row->restoration_site_id;
            $totalRecords     = (int) ($row->total_records ?? 0);
            $aliveCount       = (int) ($row->alive_count ?? 0);
            $replacementCount = (int) ($row->replacement_count ?? 0);
            $denominator      = $includeReplacements ? $totalRecords : max($totalRecords - $replacementCount, 0);
            $rate             = $denominator > 0 ? round($aliveCount * 100.0 / $denominator, 2) : null;

            $map[$siteId] = [
                'plantation_count' => $totalRecords,
                'survival_rate'    => $totalRecords > 0 ? $rate : null,
            ];
        }

        return $map;
    }

    /**
     * Aggregate the configured survival methodology across all non-deleted sites.
     *
     * @return array{
     *   total:int,
     *   alive_count:int,
     *   dead_count:int,
     *   observed_dead_count:int,
     *   monitored_count:int,
     *   unmonitored_count:int,
     *   replacement_count:int,
     *   denominator:int,
     *   survival_rate:float|null,
     *   coverage_percent:float|null
     * }
     */
    public function overallSurvivalSummary(): array
    {
        $cfg                 = config('monitoring.survival');
        $includeReplacements = (bool) ($cfg['include_replacements_in_denominator'] ?? false);
        $unmonitoredTreatment = $cfg['unmonitored_treatment'] ?? 'exclude';
        $hasReplacementCol   = $this->columnExists('plantation_records', 'is_replacement');
        $replacementExpr     = $hasReplacementCol ? 'pr.is_replacement' : 'FALSE';
        $hasSeedlingsCol     = $this->columnExists('plantation_records', 'seedlings_planted');
        $baselineExpr        = $hasSeedlingsCol ? 'COALESCE(pr.seedlings_planted, 1)' : '1';
        $hasCountsCols       = $this->columnExists('monitoring_records', 'survived_count')
            && $this->columnExists('monitoring_records', 'dead_count');
        $mrSelect            = $hasCountsCols
            ? 'mr.plantation_record_id, mr.survival_status, mr.survived_count, mr.dead_count'
            : 'mr.plantation_record_id, mr.survival_status, NULL AS survived_count, NULL AS dead_count';

        $aliveExpr = "CASE
            WHEN mr_last.survived_count IS NOT NULL OR mr_last.dead_count IS NOT NULL
                THEN CASE
                    WHEN COALESCE(mr_last.survived_count, 0) <= 0 THEN 0
                    WHEN COALESCE(mr_last.survived_count, 0) >= {$baselineExpr} THEN {$baselineExpr}
                    ELSE COALESCE(mr_last.survived_count, 0)
                END
            WHEN mr_last.survival_status = 'alive' THEN {$baselineExpr}
            ELSE 0
        END";
        $deadExpr = "CASE
            WHEN mr_last.survived_count IS NOT NULL OR mr_last.dead_count IS NOT NULL
                THEN CASE
                    WHEN COALESCE(mr_last.dead_count, 0) <= 0 THEN 0
                    WHEN COALESCE(mr_last.dead_count, 0) >= {$baselineExpr} THEN {$baselineExpr}
                    ELSE COALESCE(mr_last.dead_count, 0)
                END
            WHEN mr_last.survival_status = 'dead' THEN {$baselineExpr}
            ELSE 0
        END";

        $row = DB::selectOne(
            "SELECT
                COALESCE(SUM({$baselineExpr}), 0) AS total_records,
                COALESCE(SUM(CASE WHEN mr_last.survival_status IS NOT NULL THEN {$baselineExpr} ELSE 0 END), 0) AS monitored,
                COALESCE(SUM({$aliveExpr}), 0) AS alive_count,
                COALESCE(SUM({$deadExpr}), 0) AS dead_count,
                COALESCE(SUM(CASE WHEN {$replacementExpr} IS TRUE THEN {$baselineExpr} ELSE 0 END), 0) AS replacement_count
            FROM plantation_records pr
            JOIN restoration_sites rs ON rs.id = pr.restoration_site_id AND rs.deleted_at IS NULL
            LEFT JOIN (
                SELECT {$mrSelect},
                       ROW_NUMBER() OVER (PARTITION BY mr.plantation_record_id ORDER BY mr.monitoring_date DESC, mr.id DESC) AS rn
                FROM monitoring_records mr
            ) mr_last ON mr_last.plantation_record_id = pr.id AND mr_last.rn = 1"
        );

        $totalRecords     = (int) ($row->total_records ?? 0);
        $monitored        = (int) ($row->monitored ?? 0);
        $aliveCount       = (int) ($row->alive_count ?? 0);
        $observedDeadCount = (int) ($row->dead_count ?? 0);
        $deadCount        = $observedDeadCount;
        $replacementCount = (int) ($row->replacement_count ?? 0);
        $unmonitored      = max($totalRecords - $monitored, 0);
        $denominator      = $includeReplacements
            ? $totalRecords
            : max($totalRecords - $replacementCount, 0);

        if ($unmonitoredTreatment === 'count_as_dead') {
            $deadCount += $unmonitored;
        }

        return [
            'total'              => $totalRecords,
            'alive_count'        => $aliveCount,
            'dead_count'         => $deadCount,
            'observed_dead_count'=> $observedDeadCount,
            'monitored_count'    => $monitored,
            'unmonitored_count'  => $unmonitored,
            'replacement_count'  => $replacementCount,
            'denominator'        => $denominator,
            'survival_rate'      => $denominator > 0
                ? round($aliveCount * 100.0 / $denominator, 2)
                : null,
            'coverage_percent'   => $totalRecords > 0
                ? round($monitored * 100.0 / $totalRecords, 2)
                : null,
        ];
    }

    /**
     * Dashboard-wide restoration analytics for all non-deleted sites.
     */
    public function restorationOverview(): array
    {
        $survival = $this->overallSurvivalSummary();
        $startMonth = now()->startOfMonth()->subMonths(11);
        $endExclusive = now()->addDay()->toDateString();
        $monthExpression = 'SUBSTR(CAST(pr.date_planted AS TEXT), 1, 7)';

        $plantingByMonth = DB::table('plantation_records as pr')
            ->join('restoration_sites as rs', 'rs.id', '=', 'pr.restoration_site_id')
            ->whereNull('rs.deleted_at')
            ->where('pr.date_planted', '>=', $startMonth->toDateString())
            ->where('pr.date_planted', '<', $endExclusive)
            ->selectRaw("{$monthExpression} AS month, COUNT(pr.id) AS count")
            ->groupByRaw($monthExpression)
            ->pluck('count', 'month')
            ->map(fn ($count) => (int) $count)
            ->all();

        $plantingTrend = [];
        for ($offset = 0; $offset < 12; $offset++) {
            $month = $startMonth->copy()->addMonths($offset);
            $key = $month->format('Y-m');
            $plantingTrend[] = [
                'month' => $key,
                'count' => $plantingByMonth[$key] ?? 0,
            ];
        }

        $plantedBySite = $this->plantedTreesBySite();
        $treesBySite = DB::table('restoration_sites as rs')
            ->whereNull('rs.deleted_at')
            ->get(['rs.id', 'rs.name'])
            ->map(fn ($site) => [
                'name' => $site->name,
                'tree_count' => (int) ($plantedBySite[$site->id] ?? 0),
            ])
            ->sortByDesc('tree_count')
            ->values()
            ->all();

        $speciesDistribution = DB::table('plantation_records as pr')
            ->join('restoration_sites as rs', 'rs.id', '=', 'pr.restoration_site_id')
            ->whereNull('rs.deleted_at')
            ->select('pr.species_name')
            ->selectRaw('COUNT(pr.id) AS count')
            ->groupBy('pr.species_name')
            ->orderByDesc('count')
            ->get()
            ->map(fn ($species) => [
                'species_name' => $species->species_name,
                'count' => (int) $species->count,
            ])
            ->values()
            ->all();

        return [
            'total_sites' => RestorationSite::count(),
            'plantation_records' => $survival['total'],
            'total_trees_planted' => $this->totalPlantedTrees(),
            'inventory_planted' => $this->inventoryPlantedTrees(),
            'planted_hectares' => round((float) RestorationSite::sum('planted_hectares'), 2),
            'protected_area_ha' => round((float) RestorationSite::sum('area_hectares'), 1),
            'monitored_records' => $survival['monitored_count'],
            'survival_rate' => $survival['survival_rate'],
            'monitoring_coverage' => $survival['coverage_percent'],
            'survival_outcomes' => [
                'alive' => $survival['alive_count'],
                'dead' => $survival['observed_dead_count'],
                'unmonitored' => $survival['unmonitored_count'],
            ],
            'planting_trend' => $plantingTrend,
            'trees_by_site' => $treesBySite,
            'species_distribution' => $speciesDistribution,
        ];
    }

    /**
     * Authoritative total of seedlings planted/released from the seedling
     * inventory ledger (falls back to quantity_planted when no movements exist).
     */
    public function inventoryPlantedTrees(?int $siteId = null): int
    {
        if (! \Illuminate\Support\Facades\Schema::hasTable('seedling_inventories')) {
            return 0;
        }

        if (\Illuminate\Support\Facades\Schema::hasTable('inventory_movements')) {
            $movements = DB::table('inventory_movements')
                ->selectRaw(
                    "seedling_inventory_id,
                     SUM(CASE WHEN type = 'planted_out' THEN -quantity ELSE 0 END) AS ledger_planted"
                )
                ->groupBy('seedling_inventory_id');

            $row = DB::table('seedling_inventories as si')
                ->leftJoinSub($movements, 'movement_totals', function ($join) {
                    $join->on('si.id', '=', 'movement_totals.seedling_inventory_id');
                })
                ->when($siteId !== null, fn ($q) => $q->where('si.restoration_site_id', $siteId))
                ->selectRaw(
                    "COALESCE(SUM(CASE WHEN movement_totals.seedling_inventory_id IS NOT NULL
                              THEN movement_totals.ledger_planted ELSE si.quantity_planted END), 0) AS total_planted"
                )
                ->first();

            return max(0, (int) ($row->total_planted ?? 0));
        }

        $total = DB::table('seedling_inventories')
            ->when($siteId !== null, fn ($q) => $q->where('restoration_site_id', $siteId))
            ->sum('quantity_planted');

        return max(0, (int) $total);
    }

    /**
     * Reconciled system-wide (or site-wide) Total Trees Planted used across
     * dashboards, public stats, and analytics so figures never diverge.
     */
    public function totalPlantedTrees(?int $siteId = null): int
    {
        if ($siteId !== null) {
            return ($this->plantedTreesBySite())[$siteId] ?? 0;
        }

        $bySite = $this->plantedTreesBySite();
        $activeSiteIds = \App\Models\RestorationSite::pluck('id')->all();
        $siteTotal = 0;
        foreach ($activeSiteIds as $id) {
            $siteTotal += $bySite[(int) $id] ?? 0;
        }

        return $siteTotal;
    }

    /**
     * Reconciled Total Trees Planted grouped by restoration_site_id.
     *
     * @return array<int, int>
     */
    public function plantedTreesBySite(): array
    {
        try {
            $ledgerByEntry = [];
            if (\Illuminate\Support\Facades\Schema::hasTable('inventory_movements')) {
                foreach (DB::table('inventory_movements')->get(['seedling_inventory_id', 'type', 'quantity']) as $m) {
                    $eid = (int) $m->seedling_inventory_id;
                    if (! array_key_exists($eid, $ledgerByEntry)) {
                        $ledgerByEntry[$eid] = 0;
                    }
                    if ($m->type === 'planted_out') {
                        $ledgerByEntry[$eid] += -(int) $m->quantity;
                    }
                }
            }

            $inventoryBySite = [];
            if (\Illuminate\Support\Facades\Schema::hasTable('seedling_inventories')) {
                foreach (DB::table('seedling_inventories')->whereNotNull('restoration_site_id')->get(['id', 'restoration_site_id', 'quantity_planted']) as $si) {
                    $sid = (int) $si->restoration_site_id;
                    $eid = (int) $si->id;
                    $planted = array_key_exists($eid, $ledgerByEntry)
                        ? $ledgerByEntry[$eid]
                        : (int) ($si->quantity_planted ?? 0);
                    $inventoryBySite[$sid] = ($inventoryBySite[$sid] ?? 0) + max(0, $planted);
                }
            }

            $recordsBySite = [];
            if (\Illuminate\Support\Facades\Schema::hasTable('plantation_records')) {
                $hasSeedlingsCol = $this->columnExists('plantation_records', 'seedlings_planted');
                $cols = $hasSeedlingsCol ? ['restoration_site_id', 'seedlings_planted'] : ['restoration_site_id'];
                foreach (DB::table('plantation_records')->whereNotNull('restoration_site_id')->get($cols) as $pr) {
                    $sid = (int) $pr->restoration_site_id;
                    $qty = $hasSeedlingsCol ? max(1, (int) ($pr->seedlings_planted ?? 1)) : 1;
                    $recordsBySite[$sid] = ($recordsBySite[$sid] ?? 0) + $qty;
                }
            }

            $projectsBySite = [];
            if ($this->columnExists('restoration_projects', 'restoration_site_id') && $this->columnExists('restoration_projects', 'trees_planted')) {
                foreach (DB::table('restoration_projects')->whereNotNull('restoration_site_id')->get(['restoration_site_id', 'trees_planted']) as $rp) {
                    $sid = (int) $rp->restoration_site_id;
                    $projectsBySite[$sid] = ($projectsBySite[$sid] ?? 0) + (int) ($rp->trees_planted ?? 0);
                }
            }

            $siteIds = array_unique(array_merge(
                array_keys($inventoryBySite),
                array_keys($recordsBySite),
                array_keys($projectsBySite),
            ));

            $result = [];
            foreach ($siteIds as $siteId) {
                $id = (int) $siteId;
                $result[$id] = max($inventoryBySite[$id] ?? 0, $recordsBySite[$id] ?? 0) + ($projectsBySite[$id] ?? 0);
            }

            return $result;
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::warning('plantedTreesBySite failed: ' . $e->getMessage());
            return [];
        }
    }

    /**
     * Portable check for whether a column exists, so newer analytics keeps
     * working on installations that haven't run later migrations yet.
     */
    private function columnExists(string $table, string $column): bool
    {
        try {
            return \Illuminate\Support\Facades\Schema::hasColumn($table, $column);
        } catch (\Throwable $e) {
            return false;
        }
    }

    public function speciesDistribution(int $siteId): array
    {
        $bySpecies = [];

        if (\Illuminate\Support\Facades\Schema::hasTable('plantation_records')) {
            $hasSeedlingsCol = $this->columnExists('plantation_records', 'seedlings_planted');
            $sumExpr = $hasSeedlingsCol ? 'COALESCE(SUM(COALESCE(seedlings_planted, 1)), 0)' : 'COUNT(*)';
            $prRows = DB::table('plantation_records')
                ->where('restoration_site_id', $siteId)
                ->selectRaw("species_name, {$sumExpr} AS count")
                ->groupBy('species_name')
                ->get();

            foreach ($prRows as $r) {
                $name = trim((string) $r->species_name);
                if ($name === '') {
                    continue;
                }
                $bySpecies[$name] = [
                    'plantation' => (int) $r->count,
                    'inventory'  => 0,
                ];
            }
        }

        if (\Illuminate\Support\Facades\Schema::hasTable('seedling_inventories')) {
            $ledgerByEntry = [];
            if (\Illuminate\Support\Facades\Schema::hasTable('inventory_movements')) {
                $mvRows = DB::table('inventory_movements')
                    ->selectRaw("seedling_inventory_id, SUM(CASE WHEN type = 'planted_out' THEN -quantity ELSE 0 END) AS ledger_planted")
                    ->groupBy('seedling_inventory_id')
                    ->get();
                foreach ($mvRows as $m) {
                    $ledgerByEntry[(int) $m->seedling_inventory_id] = max(0, (int) $m->ledger_planted);
                }
            }

            $siRows = DB::table('seedling_inventories')
                ->where('restoration_site_id', $siteId)
                ->get(['id', 'species_name', 'quantity_planted']);

            foreach ($siRows as $si) {
                $name = trim((string) $si->species_name);
                if ($name === '') {
                    continue;
                }
                $eid = (int) $si->id;
                $planted = array_key_exists($eid, $ledgerByEntry)
                    ? $ledgerByEntry[$eid]
                    : max(0, (int) ($si->quantity_planted ?? 0));
                if ($planted <= 0) {
                    continue;
                }
                if (! isset($bySpecies[$name])) {
                    $bySpecies[$name] = ['plantation' => 0, 'inventory' => 0];
                }
                $bySpecies[$name]['inventory'] += $planted;
            }
        }

        $counts = [];
        foreach ($bySpecies as $name => $sources) {
            $count = max($sources['plantation'], $sources['inventory']);
            if ($count > 0) {
                $counts[$name] = $count;
            }
        }

        if (empty($counts)) {
            return [];
        }

        arsort($counts);
        $total = array_sum($counts);

        $result = [];
        foreach ($counts as $name => $count) {
            $result[] = [
                'species_name' => $name,
                'count'        => $count,
                'percentage'   => $total > 0 ? round($count * 100.0 / $total, 2) : 0.0,
            ];
        }

        return $result;
    }

    public function monthlyGrowthTrend(int $siteId): array
    {
        $rows = DB::select(
            "SELECT SUBSTR(CAST(monitoring_date AS TEXT), 1, 7) AS month,
                    AVG(height_cm) AS avg_height
             FROM monitoring_records mr
             JOIN plantation_records pr ON mr.plantation_record_id = pr.id
             WHERE pr.restoration_site_id = ?
             GROUP BY SUBSTR(CAST(monitoring_date AS TEXT), 1, 7)
             ORDER BY month",
            [$siteId]
        );

        return array_map(fn($r) => [
            'month'      => substr((string) $r->month, 0, 7), // YYYY-MM
            'avg_height' => round((float) $r->avg_height, 2),
        ], $rows);
    }

    public function ecosystemMonthlyAverages(int $siteId): array
    {
        $rows = DB::select(
            "SELECT SUBSTR(CAST(measurement_date AS TEXT), 1, 7) AS month,
                    AVG(soil_salinity_ppt) AS avg_salinity,
                    AVG(water_ph) AS avg_ph,
                    AVG(water_temp_celsius) AS avg_temp
             FROM ecosystem_records
             WHERE restoration_site_id = ?
             GROUP BY SUBSTR(CAST(measurement_date AS TEXT), 1, 7)
             ORDER BY month",
            [$siteId]
        );

        return array_map(fn($r) => [
            'month'        => substr((string) $r->month, 0, 7),
            'avg_salinity' => round((float) $r->avg_salinity, 2),
            'avg_ph'       => round((float) $r->avg_ph, 2),
            'avg_temp'     => round((float) $r->avg_temp, 2),
        ], $rows);
    }

    /**
     * Survival rate breakdown by species for a site.
     */
    public function survivalBySpecies(int $siteId): array
    {
        $rows = DB::select(
            "SELECT
                pr.species_name,
                COUNT(pr.id) AS total,
                COUNT(CASE WHEN mr_last.survival_status = 'alive' THEN 1 END) AS alive_count,
                COUNT(CASE WHEN mr_last.survival_status = 'dead'  THEN 1 END) AS dead_count
            FROM plantation_records pr
            LEFT JOIN (
                SELECT mr.plantation_record_id,
                       mr.survival_status,
                       ROW_NUMBER() OVER (PARTITION BY mr.plantation_record_id ORDER BY mr.monitoring_date DESC) AS rn
                FROM monitoring_records mr
            ) mr_last ON mr_last.plantation_record_id = pr.id AND mr_last.rn = 1
            WHERE pr.restoration_site_id = ?
            GROUP BY pr.species_name",
            [$siteId]
        );

        return array_map(fn($r) => [
            'species_name' => $r->species_name,
            'total'        => (int) $r->total,
            'alive_count'  => (int) $r->alive_count,
            'dead_count'   => (int) $r->dead_count,
            'survival_rate'=> $r->total > 0
                ? round($r->alive_count * 100.0 / $r->total, 2)
                : 0.0,
        ], $rows);
    }

    /**
     * Growth stage distribution (seedling / sapling / juvenile / mature).
     */
    public function growthStageDistribution(int $siteId): array
    {
        $rows = DB::select(
            "SELECT mr_last.growth_stage, COUNT(*) AS count
            FROM (
                SELECT mr.plantation_record_id, mr.growth_stage,
                       ROW_NUMBER() OVER (PARTITION BY mr.plantation_record_id ORDER BY mr.monitoring_date DESC) AS rn
                FROM monitoring_records mr
                JOIN plantation_records pr ON mr.plantation_record_id = pr.id
                WHERE pr.restoration_site_id = ?
            ) mr_last
            WHERE mr_last.rn = 1
            GROUP BY mr_last.growth_stage",
            [$siteId]
        );

        return array_map(fn($r) => [
            'stage' => $r->growth_stage,
            'count' => (int) $r->count,
        ], $rows);
    }

    /**
     * Call the ML service to get a predictive growth forecast.
     * Returns the ML service response or null if unavailable.
     */
    public function predictGrowth(int $siteId, int $monthsAhead = 6): ?array
    {
        // Fetch historical monthly growth data
        $historical = $this->monthlyGrowthTrend($siteId);

        if (count($historical) < 2) {
            return ['error' => 'Not enough historical data for prediction (need at least 2 months).'];
        }

        $mlUrl = config('services.ml.url', 'http://127.0.0.1:8001');

        try {
            $response = Http::timeout(10)->post("{$mlUrl}/predict-growth", [
                'historical'   => $historical,
                'months_ahead' => $monthsAhead,
            ]);

            if ($response->successful()) {
                $result = $response->json();

                // Attach labeling + validation metadata so the prediction is
                // never mistaken for observed data. All values are derived from
                // the actual request/inputs — nothing is fabricated.
                $result['meta'] = $this->predictionMeta($historical, $monthsAhead, $result['rmse'] ?? null);

                return $result;
            }

            Log::warning('[Analytics] ML growth prediction failed: ' . $response->body());
            return ['error' => 'ML service returned an error.'];
        } catch (\Exception $e) {
            Log::warning('[Analytics] ML growth prediction unavailable: ' . $e->getMessage());
            return ['error' => 'ML service unavailable.'];
        }
    }

    /**
     * Build labeling/validation metadata for a growth prediction.
     * Keeps predictions clearly distinguished from observed monitoring data.
     */
    private function predictionMeta(array $historical, int $monthsAhead, $rmse): array
    {
        $months = array_column($historical, 'month');

        return [
            'is_prediction'     => true,
            'model_name'        => 'Linear regression (least squares) growth trend',
            'model_version'     => 'growth-linreg-v1',
            'prediction_date'   => now()->toIso8601String(),
            'forecast_months'   => $monthsAhead,
            'history_months'    => count($historical),
            'history_range'     => [
                'from' => $months[0] ?? null,
                'to'   => $months[count($months) - 1] ?? null,
            ],
            'inputs'            => ['avg_monthly_height_cm from monitoring_records'],
            'confidence_interval' => '95% (±1.96 × RMSE)',
            'rmse_cm'           => $rmse,
            'validation_note'   => 'Prototype forecast from limited history. Not validated against held-out data; treat as indicative only and confirm against subsequent field observations.',
        ];
    }
}
