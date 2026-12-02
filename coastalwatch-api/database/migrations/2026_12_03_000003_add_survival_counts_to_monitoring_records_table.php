<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('monitoring_records', function (Blueprint $table) {
            if (! Schema::hasColumn('monitoring_records', 'survived_count')) {
                $table->unsignedInteger('survived_count')->nullable()->after('survival_status');
            }
            if (! Schema::hasColumn('monitoring_records', 'dead_count')) {
                $table->unsignedInteger('dead_count')->nullable()->after('survived_count');
            }
        });
    }

    public function down(): void
    {
        Schema::table('monitoring_records', function (Blueprint $table) {
            $cols = array_filter(['survived_count', 'dead_count'], fn ($c) => Schema::hasColumn('monitoring_records', $c));
            if (! empty($cols)) {
                $table->dropColumn($cols);
            }
        });
    }
};
