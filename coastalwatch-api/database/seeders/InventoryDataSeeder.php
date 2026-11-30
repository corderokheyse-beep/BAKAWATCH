<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * InventoryDataSeeder
 *
 * Seeds 11 months (Jan–Nov 2024) of mangrove seedling nursery inventory
 * from MENRO Gloria PDF reports.
 *
 * Nursery : LGU Gloria Municipal Nursery (ID 5)
 * Site    : Agsalin Mangrove Reserve (ID 1) — primary planting destination
 *
 * Species IDs from mangrove_species table:
 *   10 = Rhizophora stylosa   (Bakauan bato)
 *    9 = Rhizophora mucronata (Bakauan babae)
 *   11 = Sonneratia alba      (Pagatpat)
 *    2 = Avicennia marina     (Bungalon)
 *    3 = Avicennia officinalis(Api-api)
 */
class InventoryDataSeeder extends Seeder
{
    // ── nursery & site ────────────────────────────────────────────────────────
    private const NURSERY_ID = 5;
    private const SITE_ID    = 1;

    // ── species map [local → DB id] ───────────────────────────────────────────
    private const SPECIES = [
        'Bakauan bato'  => 10,   // Rhizophora stylosa
        'Bakauan babae' =>  9,   // Rhizophora mucronata
        'Pagatpat'      => 11,   // Sonneratia alba
        'Bungalon'      =>  2,   // Avicennia marina
        'Api-api'       =>  3,   // Avicennia officinalis
    ];

    /*
     * Monthly breakdown per species (from PDF reports).
     * Fields per species row: [new, mortality, released]
     * "new"      = propagules/seedlings added
     * "mortality"= deaths recorded
     * "released" = distributed to planting site
     *
     * Monthly totals verified against PDF summary rows:
     * Jan : new 700, mort 31, released  60
     * Feb : new 130, mort 22, released  65
     * Mar : new  60, mort 18, released  38
     * Apr : new  90, mort 18, released  38
     * May : new  80, mort 20, released  43
     * Jun : new  60, mort 18, released  38
     * Jul : new 130, mort 15, released  60
     * Aug : new  90, mort 12, released  38
     * Sep : new  60, mort 12, released  30
     * Oct : new  80, mort 16, released  41
     * Nov : new  60, mort 12, released  30
     */
    private array $monthlySpeciesData = [
        // ── January 2024 ─────────────────────────────────────────────────────
        '2024-01' => [
            'Bakauan bato'  => ['new' => 200, 'mortality' =>  8, 'released' => 15],
            'Bakauan babae' => ['new' => 180, 'mortality' =>  7, 'released' => 15],
            'Pagatpat'      => ['new' => 150, 'mortality' =>  6, 'released' => 10],
            'Bungalon'      => ['new' => 100, 'mortality' =>  5, 'released' => 10],
            'Api-api'       => ['new' =>  70, 'mortality' =>  5, 'released' => 10],
        ],
        // ── February 2024 ────────────────────────────────────────────────────
        '2024-02' => [
            'Bakauan bato'  => ['new' =>  40, 'mortality' =>  6, 'released' => 18],
            'Bakauan babae' => ['new' =>  35, 'mortality' =>  6, 'released' => 18],
            'Pagatpat'      => ['new' =>  25, 'mortality' =>  4, 'released' => 12],
            'Bungalon'      => ['new' =>  18, 'mortality' =>  3, 'released' =>  9],
            'Api-api'       => ['new' =>  12, 'mortality' =>  3, 'released' =>  8],
        ],
        // ── March 2024 ───────────────────────────────────────────────────────
        '2024-03' => [
            'Bakauan bato'  => ['new' =>  18, 'mortality' =>  5, 'released' => 10],
            'Bakauan babae' => ['new' =>  16, 'mortality' =>  5, 'released' => 10],
            'Pagatpat'      => ['new' =>  12, 'mortality' =>  4, 'released' =>  8],
            'Bungalon'      => ['new' =>   8, 'mortality' =>  2, 'released' =>  5],
            'Api-api'       => ['new' =>   6, 'mortality' =>  2, 'released' =>  5],
        ],
        // ── April 2024 ───────────────────────────────────────────────────────
        '2024-04' => [
            'Bakauan bato'  => ['new' =>  28, 'mortality' =>  5, 'released' => 10],
            'Bakauan babae' => ['new' =>  24, 'mortality' =>  5, 'released' => 10],
            'Pagatpat'      => ['new' =>  18, 'mortality' =>  4, 'released' =>  8],
            'Bungalon'      => ['new' =>  12, 'mortality' =>  2, 'released' =>  5],
            'Api-api'       => ['new' =>   8, 'mortality' =>  2, 'released' =>  5],
        ],
        // ── May 2024 ─────────────────────────────────────────────────────────
        '2024-05' => [
            'Bakauan bato'  => ['new' =>  24, 'mortality' =>  6, 'released' => 12],
            'Bakauan babae' => ['new' =>  22, 'mortality' =>  5, 'released' => 12],
            'Pagatpat'      => ['new' =>  16, 'mortality' =>  4, 'released' =>  8],
            'Bungalon'      => ['new' =>  10, 'mortality' =>  3, 'released' =>  6],
            'Api-api'       => ['new' =>   8, 'mortality' =>  2, 'released' =>  5],
        ],
        // ── June 2024 ────────────────────────────────────────────────────────
        '2024-06' => [
            'Bakauan bato'  => ['new' =>  18, 'mortality' =>  5, 'released' => 10],
            'Bakauan babae' => ['new' =>  16, 'mortality' =>  5, 'released' => 10],
            'Pagatpat'      => ['new' =>  12, 'mortality' =>  4, 'released' =>  8],
            'Bungalon'      => ['new' =>   8, 'mortality' =>  2, 'released' =>  5],
            'Api-api'       => ['new' =>   6, 'mortality' =>  2, 'released' =>  5],
        ],
        // ── July 2024 ────────────────────────────────────────────────────────
        '2024-07' => [
            'Bakauan bato'  => ['new' =>  38, 'mortality' =>  4, 'released' => 16],
            'Bakauan babae' => ['new' =>  34, 'mortality' =>  4, 'released' => 16],
            'Pagatpat'      => ['new' =>  26, 'mortality' =>  3, 'released' => 12],
            'Bungalon'      => ['new' =>  18, 'mortality' =>  2, 'released' =>  8],
            'Api-api'       => ['new' =>  14, 'mortality' =>  2, 'released' =>  8],
        ],
        // ── August 2024 ──────────────────────────────────────────────────────
        '2024-08' => [
            'Bakauan bato'  => ['new' =>  28, 'mortality' =>  3, 'released' => 10],
            'Bakauan babae' => ['new' =>  24, 'mortality' =>  3, 'released' => 10],
            'Pagatpat'      => ['new' =>  18, 'mortality' =>  2, 'released' =>  8],
            'Bungalon'      => ['new' =>  12, 'mortality' =>  2, 'released' =>  5],
            'Api-api'       => ['new' =>   8, 'mortality' =>  2, 'released' =>  5],
        ],
        // ── September 2024 ───────────────────────────────────────────────────
        '2024-09' => [
            'Bakauan bato'  => ['new' =>  18, 'mortality' =>  3, 'released' =>  8],
            'Bakauan babae' => ['new' =>  16, 'mortality' =>  3, 'released' =>  8],
            'Pagatpat'      => ['new' =>  12, 'mortality' =>  2, 'released' =>  6],
            'Bungalon'      => ['new' =>   8, 'mortality' =>  2, 'released' =>  4],
            'Api-api'       => ['new' =>   6, 'mortality' =>  2, 'released' =>  4],
        ],
        // ── October 2024 ─────────────────────────────────────────────────────
        '2024-10' => [
            'Bakauan bato'  => ['new' =>  24, 'mortality' =>  4, 'released' => 11],
            'Bakauan babae' => ['new' =>  22, 'mortality' =>  4, 'released' => 11],
            'Pagatpat'      => ['new' =>  16, 'mortality' =>  3, 'released' =>  8],
            'Bungalon'      => ['new' =>  10, 'mortality' =>  3, 'released' =>  6],
            'Api-api'       => ['new' =>   8, 'mortality' =>  2, 'released' =>  5],
        ],
        // ── November 2024 ────────────────────────────────────────────────────
        '2024-11' => [
            'Bakauan bato'  => ['new' =>  18, 'mortality' =>  3, 'released' =>  8],
            'Bakauan babae' => ['new' =>  16, 'mortality' =>  3, 'released' =>  8],
            'Pagatpat'      => ['new' =>  12, 'mortality' =>  2, 'released' =>  6],
            'Bungalon'      => ['new' =>   8, 'mortality' =>  2, 'released' =>  4],
            'Api-api'       => ['new' =>   6, 'mortality' =>  2, 'released' =>  4],
        ],
    ];

    public function run(): void
    {
        // ── 1. Clear existing inventory data for this nursery to avoid dupes ──
        $existingInventoryIds = DB::table('seedling_inventories')
            ->where('nursery_id', self::NURSERY_ID)
            ->pluck('id');

        if ($existingInventoryIds->isNotEmpty()) {
            DB::table('inventory_movements')
                ->whereIn('seedling_inventory_id', $existingInventoryIds)
                ->delete();
            DB::table('seedling_inventories')
                ->whereIn('id', $existingInventoryIds)
                ->delete();
        }

        // ── 2. Build running balance per species across months ────────────────
        // Starting balances at Jan 1, 2024 (all zero — first month)
        $runningBalance = [
            'Bakauan bato'  => 0,
            'Bakauan babae' => 0,
            'Pagatpat'      => 0,
            'Bungalon'      => 0,
            'Api-api'       => 0,
        ];

        foreach ($this->monthlySpeciesData as $yearMonth => $speciesRows) {
            [$year, $month] = explode('-', $yearMonth);
            $recordDate = "{$yearMonth}-01";   // first of the month

            foreach ($speciesRows as $localName => $counts) {
                $speciesId = self::SPECIES[$localName];
                $beginning = $runningBalance[$localName];
                $new       = $counts['new'];
                $mortality = $counts['mortality'];
                $released  = $counts['released'];
                $ending    = $beginning + $new - $mortality - $released;

                // ── 2a. seedling_inventories row ─────────────────────────────
                $inventoryId = DB::table('seedling_inventories')->insertGetId([
                    'nursery_id'           => self::NURSERY_ID,
                    'restoration_site_id'  => self::SITE_ID,
                    'mangrove_species_id'  => $speciesId,
                    'quantity'             => $ending,       // current stock
                    'beginning_stock'      => $beginning,
                    'collection_date'      => $recordDate,
                    'notes'                => "Monthly report {$yearMonth}: {$localName}. "
                                            . "Beginning={$beginning}, New={$new}, "
                                            . "Mortality={$mortality}, Released={$released}, Ending={$ending}.",
                    'created_at'           => now(),
                    'updated_at'           => now(),
                ]);

                // ── 2b. inventory_movements ledger entries ────────────────────
                $movementDate = $recordDate;

                // New collection / propagule gathering
                if ($new > 0) {
                    DB::table('inventory_movements')->insert([
                        'seedling_inventory_id' => $inventoryId,
                        'movement_type'         => 'added',
                        'quantity'              => $new,
                        'notes'                 => "New collection — {$localName} ({$yearMonth})",
                        'movement_date'         => $movementDate,
                        'created_at'            => now(),
                        'updated_at'            => now(),
                    ]);
                }

                // Mortality / damaged loss
                if ($mortality > 0) {
                    DB::table('inventory_movements')->insert([
                        'seedling_inventory_id' => $inventoryId,
                        'movement_type'         => 'damaged',
                        'quantity'              => $mortality,
                        'notes'                 => "Mortality — {$localName} ({$yearMonth})",
                        'movement_date'         => $movementDate,
                        'created_at'            => now(),
                        'updated_at'            => now(),
                    ]);
                }

                // Released to planting site
                if ($released > 0) {
                    DB::table('inventory_movements')->insert([
                        'seedling_inventory_id' => $inventoryId,
                        'movement_type'         => 'released',
                        'quantity'              => $released,
                        'notes'                 => "Released to planting site — {$localName} ({$yearMonth})",
                        'movement_date'         => $movementDate,
                        'created_at'            => now(),
                        'updated_at'            => now(),
                    ]);
                }

                // Update running balance for next month
                $runningBalance[$localName] = max(0, $ending);
            }
        }

        $this->command->info('InventoryDataSeeder: 11 months × 5 species seeded successfully.');
        $this->command->info('Nursery: LGU Gloria Municipal Nursery (ID 5)');
        $this->command->info('Site:    Agsalin Mangrove Reserve (ID 1)');
    }
}
