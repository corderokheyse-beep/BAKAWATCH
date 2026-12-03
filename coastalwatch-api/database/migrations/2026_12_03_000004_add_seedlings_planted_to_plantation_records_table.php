<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('plantation_records', function (Blueprint $table) {
            if (! Schema::hasColumn('plantation_records', 'seedlings_planted')) {
                $table->unsignedInteger('seedlings_planted')->nullable()->after('species_name');
            }
        });
    }

    public function down(): void
    {
        Schema::table('plantation_records', function (Blueprint $table) {
            if (Schema::hasColumn('plantation_records', 'seedlings_planted')) {
                $table->dropColumn('seedlings_planted');
            }
        });
    }
};
