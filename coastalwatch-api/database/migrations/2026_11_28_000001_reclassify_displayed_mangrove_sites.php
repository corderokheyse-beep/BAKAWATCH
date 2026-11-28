<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private const SITES = [
        ['barangay' => 'Balete', 'name' => 'Brgy. Balete Mangrove Protected Area', 'site_type' => 'protected_area', 'legacy' => ['Balete Mangrove Restoration Site']],
        ['barangay' => 'Sta. Theresa', 'name' => 'Brgy. Sta. Theresa Mangrove Protected Area', 'site_type' => 'protected_area', 'legacy' => ['Sta. Theresa Fish Sanctuary', 'Sta. Theresa Fish Sanctuary and Mangrove Reserve']],
        ['barangay' => 'Tambong', 'name' => 'Brgy. Tambong Mangrove Planting Site', 'site_type' => 'planting_site', 'legacy' => ['Tambong Mangrove Conservation Zone']],
        ['barangay' => 'Agsalin', 'name' => 'Brgy. Agsalin Mangrove Planting Site', 'site_type' => 'planting_site', 'legacy' => ['Agsalin Mangrove Reserve']],
        ['barangay' => 'Maragooc', 'name' => 'Brgy. Maragooc Identified Mangrove Area', 'site_type' => 'identified_mangrove_area', 'legacy' => ['Maragooc Coastal Mangrove Zone']],
        ['barangay' => 'Guimbonan', 'name' => 'Brgy. Guimbonan Identified Mangrove Area', 'site_type' => 'identified_mangrove_area', 'legacy' => ['Guimbonan Mangrove Belt']],
    ];

    public function up(): void
    {
        foreach (self::SITES as $site) {
            DB::table('restoration_sites')
                ->whereNull('deleted_at')
                ->where(function ($query) use ($site) {
                    $query->where('barangay', $site['barangay'])
                        ->orWhereIn('name', $site['legacy']);
                })
                ->update([
                    'name' => $site['name'],
                    'barangay' => $site['barangay'],
                    'site_type' => $site['site_type'],
                    'updated_at' => now(),
                ]);
        }
    }

    public function down(): void
    {
        $legacySites = [
            ['barangay' => 'Balete', 'name' => 'Balete Mangrove Restoration Site', 'site_type' => 'planting_site'],
            ['barangay' => 'Sta. Theresa', 'name' => 'Sta. Theresa Fish Sanctuary', 'site_type' => 'planting_site'],
            ['barangay' => 'Tambong', 'name' => 'Tambong Mangrove Conservation Zone', 'site_type' => 'planting_site'],
            ['barangay' => 'Agsalin', 'name' => 'Agsalin Mangrove Reserve', 'site_type' => 'planting_site'],
            ['barangay' => 'Maragooc', 'name' => 'Maragooc Coastal Mangrove Zone', 'site_type' => 'mangrove_area'],
            ['barangay' => 'Guimbonan', 'name' => 'Guimbonan Mangrove Belt', 'site_type' => 'mangrove_area'],
        ];

        foreach ($legacySites as $site) {
            DB::table('restoration_sites')
                ->whereNull('deleted_at')
                ->where('barangay', $site['barangay'])
                ->update([
                    'name' => $site['name'],
                    'site_type' => $site['site_type'],
                    'updated_at' => now(),
                ]);
        }
    }
};
