<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('restoration_sites')->whereIn('id', [6, 7])->update(['deleted_at' => now()]);
    }

    public function down(): void
    {
        DB::table('restoration_sites')->whereIn('id', [6, 7])->update(['deleted_at' => null]);
    }
};
