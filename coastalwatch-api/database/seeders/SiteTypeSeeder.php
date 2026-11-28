<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Back-fills site_type for all starter Gloria barangay sites.
 *
 * Protected areas : Balete, Sta. Theresa
 * Planting sites  : Tambong, Agsalin
 * Identified areas: Maragooc, Guimbonan
 *
 * All other barangays default to 'planting_site' (the column default).
 *
 * Safe to run multiple times — idempotent.
 *
 * Run:
 *   php artisan db:seed --class="Database\Seeders\SiteTypeSeeder" --force
 */
class SiteTypeSeeder extends Seeder
{
    public function run(): void
    {
        $protectedAreas = ['Balete', 'Sta. Theresa'];
        $updatedProtected = DB::table('restoration_sites')
            ->whereIn('barangay', $protectedAreas)
            ->whereNull('deleted_at')
            ->update(['site_type' => 'protected_area']);

        // Identified natural mangrove areas
        $mangroveAreas = ['Maragooc', 'Guimbonan'];

        $updatedMangrove = DB::table('restoration_sites')
            ->whereIn('barangay', $mangroveAreas)
            ->whereNull('deleted_at')
            ->update(['site_type' => 'identified_mangrove_area']);

        // Planting / restoration sites
        $plantingSites = ['Tambong', 'Agsalin', 'San Antonio', 'Kawit', 'Lucio Laurel'];

        $updatedPlanting = DB::table('restoration_sites')
            ->whereIn('barangay', $plantingSites)
            ->whereNull('deleted_at')
            ->update(['site_type' => 'planting_site']);

        $this->command?->info("Site types back-filled: {$updatedProtected} protected areas, {$updatedPlanting} planting sites, {$updatedMangrove} identified mangrove areas.");
    }
}
