<?php

namespace Database\Seeders;

use App\Models\InventoryMovement;
use App\Models\Nursery;
use App\Models\RestorationSite;
use App\Models\SeedlingInventory;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class MangroveInventoryJanuaryNovemberSeeder extends Seeder
{
    private const YEAR = 2026;

    private const SPECIES = [
        'Bakauan bato',
        'Bakauan babae',
        'Pagatpat',
        'Bungalon',
        'Api-api',
    ];

    private const MONTHS = [
        'January' => [
            ['Bakauan bato', 0, 250, 10, 20, 'Tambong'],
            ['Bakauan babae', 0, 180, 8, 15, 'Sta. Theresa'],
            ['Pagatpat', 0, 100, 5, 10, 'Balete'],
            ['Bungalon', 0, 120, 6, 10, 'Agsalin'],
            ['Api-api', 0, 50, 2, 5, 'Tambong'],
        ],
        'February' => [
            ['Bakauan bato', 220, 50, 8, 25, 'Agsalin'],
            ['Bakauan babae', 157, 30, 5, 15, 'Balete'],
            ['Pagatpat', 85, 20, 3, 10, 'Sta. Theresa'],
            ['Bungalon', 104, 20, 4, 10, 'Tambong'],
            ['Api-api', 43, 10, 2, 5, 'Agsalin'],
        ],
        'March' => [
            ['Bakauan bato', 237, 20, 7, 15, 'Tambong'],
            ['Bakauan babae', 167, 15, 4, 10, 'Agsalin'],
            ['Pagatpat', 92, 10, 3, 5, 'Balete'],
            ['Bungalon', 110, 10, 3, 5, 'Sta. Theresa'],
            ['Api-api', 46, 5, 1, 3, 'Agsalin'],
        ],
        'April' => [
            ['Bakauan bato', 235, 30, 6, 15, 'Balete'],
            ['Bakauan babae', 168, 20, 4, 10, 'Tambong'],
            ['Pagatpat', 94, 15, 3, 5, 'Agsalin'],
            ['Bungalon', 112, 15, 3, 5, 'Sta. Theresa'],
            ['Api-api', 47, 10, 2, 3, 'Balete'],
        ],
        'May' => [
            ['Bakauan bato', 244, 30, 7, 20, 'Agsalin'],
            ['Bakauan babae', 174, 20, 5, 10, 'Sta. Theresa'],
            ['Pagatpat', 101, 10, 3, 5, 'Tambong'],
            ['Bungalon', 119, 10, 3, 5, 'Balete'],
            ['Api-api', 52, 10, 2, 3, 'Agsalin'],
        ],
        'June' => [
            ['Bakauan bato', 247, 20, 6, 15, 'Tambong'],
            ['Bakauan babae', 179, 15, 4, 10, 'Balete'],
            ['Pagatpat', 103, 10, 3, 5, 'Sta. Theresa'],
            ['Bungalon', 121, 10, 3, 5, 'Agsalin'],
            ['Api-api', 59, 5, 2, 3, 'Tambong'],
        ],
        'July' => [
            ['Bakauan bato', 246, 50, 5, 20, 'Agsalin'],
            ['Bakauan babae', 180, 30, 4, 15, 'Tambong'],
            ['Pagatpat', 105, 20, 2, 10, 'Balete'],
            ['Bungalon', 123, 20, 3, 10, 'Sta. Theresa'],
            ['Api-api', 59, 10, 1, 5, 'Agsalin'],
        ],
        'August' => [
            ['Bakauan bato', 271, 30, 4, 15, 'Tambong'],
            ['Bakauan babae', 191, 20, 3, 10, 'Sta. Theresa'],
            ['Pagatpat', 113, 15, 2, 5, 'Balete'],
            ['Bungalon', 130, 15, 2, 5, 'Agsalin'],
            ['Api-api', 63, 10, 1, 3, 'Tambong'],
        ],
        'September' => [
            ['Bakauan bato', 282, 20, 4, 10, 'Agsalin'],
            ['Bakauan babae', 198, 15, 3, 8, 'Balete'],
            ['Pagatpat', 121, 10, 2, 5, 'Sta. Theresa'],
            ['Bungalon', 138, 10, 2, 5, 'Tambong'],
            ['Api-api', 69, 5, 1, 2, 'Agsalin'],
        ],
        'October' => [
            ['Bakauan bato', 288, 25, 5, 15, 'Balete'],
            ['Bakauan babae', 202, 20, 4, 10, 'Tambong'],
            ['Pagatpat', 124, 10, 2, 5, 'Agsalin'],
            ['Bungalon', 141, 15, 3, 8, 'Sta. Theresa'],
            ['Api-api', 71, 10, 2, 3, 'Balete'],
        ],
        'November' => [
            ['Bakauan bato', 293, 20, 4, 10, 'Tambong'],
            ['Bakauan babae', 208, 15, 3, 8, 'Agsalin'],
            ['Pagatpat', 127, 10, 2, 5, 'Balete'],
            ['Bungalon', 145, 10, 2, 5, 'Tambong'],
            ['Api-api', 76, 5, 1, 2, 'Sta. Theresa'],
        ],
    ];

    public function run(): void
    {
        $admin = User::query()->where('role', 'admin')->where('is_active', true)->first();
        if (! $admin) {
            throw new \RuntimeException('Cannot seed mangrove inventory without an active administrator.');
        }

        Nursery::updateOrCreate(
            ['name' => 'LGU Gloria Municipal Nursery'],
            ['location' => 'Gloria, Oriental Mindoro', 'is_active' => true]
        );

        $monthIndex = array_flip(array_keys(self::MONTHS));
        $count = 0;

        DB::transaction(function () use ($admin, $monthIndex, &$count) {
            foreach (self::MONTHS as $month => $rows) {
                $monthNumber = $monthIndex[$month] + 1;
                foreach ($rows as [$species, $beginning, $added, $mortality, $released, $destination]) {
                    $ending = $beginning + $added - $mortality - $released;
                    $site = RestorationSite::query()
                        ->where('barangay', $destination)
                        ->orWhere('name', 'like', "%{$destination}%")
                        ->first();

                    if (! $site) {
                        $site = RestorationSite::create([
                            'created_by' => $admin->id,
                            'name' => "{$destination} Mangrove Release Destination",
                            'description' => "Inventory release destination in Barangay {$destination}, Gloria, Oriental Mindoro.",
                            'barangay' => $destination,
                            'status' => 'active',
                        ]);
                    }

                    $date = sprintf('%04d-%02d-01', self::YEAR, $monthNumber);
                    $marker = "MENRO GLORIA INVENTORY: {$month} " . self::YEAR . " — {$species}";
                    $entry = SeedlingInventory::updateOrCreate(
                        ['notes' => $marker],
                        [
                            'restoration_site_id' => $site->id,
                            'recorded_by' => $admin->id,
                            'species_name' => $species,
                            'source_nursery' => 'LGU Gloria Municipal Nursery',
                            'date_received' => $date,
                            'beginning_stock' => $beginning,
                            'quantity_received' => $added,
                            'quantity_planted' => $released,
                            'quantity_damaged' => $mortality,
                            'stage' => 'seedling',
                        ]
                    );

                    $entry->movements()
                        ->where('note', 'like', 'MENRO historical inventory:%')
                        ->delete();

                    $movements = [];
                    if ($beginning > 0) {
                        $movements[] = ['stock_in', $beginning, 'Beginning stock'];
                    }
                    if ($added > 0) {
                        $movements[] = ['stock_in', $added, 'New seedlings'];
                    }
                    if ($mortality > 0) {
                        $movements[] = ['lost', -$mortality, 'Mortality'];
                    }
                    if ($released > 0) {
                        $movements[] = ['planted_out', -$released, "Released to {$destination}"];
                    }

                    foreach ($movements as [$type, $quantity, $description]) {
                        InventoryMovement::create([
                            'seedling_inventory_id' => $entry->id,
                            'recorded_by' => $admin->id,
                            'type' => $type,
                            'quantity' => $quantity,
                            'movement_date' => $date,
                            'note' => "MENRO historical inventory: {$month} " . self::YEAR . " — {$description}. Ending stock: {$ending}.",
                        ]);
                    }
                    $count++;
                }
            }
        });

        $this->command?->info("Seeded {$count} January–November mangrove inventory records for " . self::YEAR . '.');
    }
}
