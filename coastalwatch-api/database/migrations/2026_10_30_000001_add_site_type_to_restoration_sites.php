<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Adds a site_type column to restoration_sites to distinguish between:
 *   - protected_area          : protected mangrove areas (Balete, Sta. Theresa)
 *   - planting_site           : planting sites (Tambong, Agsalin)
 *   - identified_mangrove_area: identified natural mangrove areas (Maragooc, Guimbonan)
 *
 * Defaults to 'planting_site' so existing records remain valid.
 * Back-fills known Gloria barangay sites to their correct type.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('restoration_sites', function (Blueprint $table) {
            $table->string('site_type', 30)->default('planting_site')->after('status');
        });

        // Back-fill the two identified natural mangrove area sites.
        $mangroveAreas = ['Maragooc', 'Guimbonan'];
        DB::table('restoration_sites')
            ->whereIn('barangay', $mangroveAreas)
            ->update(['site_type' => 'identified_mangrove_area']);

        // Explicitly classify the protected and planting sites.
        DB::table('restoration_sites')
            ->whereIn('barangay', ['Balete', 'Sta. Theresa'])
            ->update(['site_type' => 'protected_area']);

        $plantingSites = ['Tambong', 'Agsalin'];
        DB::table('restoration_sites')
            ->whereIn('barangay', $plantingSites)
            ->update(['site_type' => 'planting_site']);
    }

    public function down(): void
    {
        Schema::table('restoration_sites', function (Blueprint $table) {
            $table->dropColumn('site_type');
        });
    }
};
