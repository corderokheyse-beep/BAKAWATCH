<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $updates = [
            'Agsalin'      => ['lat' => 12.8838292, 'lng' => 121.4842000],
            'Maragooc'     => ['lat' => 12.8965308, 'lng' => 121.4835000],
            'Guimbonan'    => ['lat' => 12.9051536, 'lng' => 121.4838000],
            'Sta. Theresa' => ['lat' => 12.9179488, 'lng' => 121.4848000],
            'Balete'       => ['lat' => 12.9349593, 'lng' => 121.4880000],
            'San Antonio'  => ['lat' => 12.9450137, 'lng' => 121.4926727],
            'Kawit'        => ['lat' => 12.9624753, 'lng' => 121.4902000],
            'Tambong'      => ['lat' => 12.9720401, 'lng' => 121.4912000],
        ];

        foreach ($updates as $barangay => $coords) {
            DB::table('restoration_sites')
                ->where('barangay', $barangay)
                ->update([
                    'latitude'   => $coords['lat'],
                    'longitude'  => $coords['lng'],
                    'updated_at' => now(),
                ]);
        }
    }

    public function down(): void
    {
        // Previous inland coordinates from 2026_10_23_000003_correct_starter_site_pin_coordinates.php
        $previous = [
            'Agsalin'      => ['lat' => 12.8838292, 'lng' => 121.4727700],
            'Maragooc'     => ['lat' => 12.8965308, 'lng' => 121.4728645],
            'Guimbonan'    => ['lat' => 12.9051536, 'lng' => 121.4748765],
            'Sta. Theresa' => ['lat' => 12.9179488, 'lng' => 121.4821010],
            'Balete'       => ['lat' => 12.9349593, 'lng' => 121.4714367],
            'San Antonio'  => ['lat' => 12.9450137, 'lng' => 121.4926727],
            'Kawit'        => ['lat' => 12.9624753, 'lng' => 121.4811897],
            'Tambong'      => ['lat' => 12.9720401, 'lng' => 121.4888646],
        ];

        foreach ($previous as $barangay => $coords) {
            DB::table('restoration_sites')
                ->where('barangay', $barangay)
                ->update([
                    'latitude'   => $coords['lat'],
                    'longitude'  => $coords['lng'],
                    'updated_at' => now(),
                ]);
        }
    }
};
