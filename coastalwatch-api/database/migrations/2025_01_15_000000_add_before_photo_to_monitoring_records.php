<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('monitoring_records')) {
            return;
        }
        Schema::table('monitoring_records', function (Blueprint $table) {
            $table->string('before_photo_url', 500)->nullable()->after('client_key');
            $table->string('before_photo_public_id', 255)->nullable()->after('before_photo_url');
        });
    }

    public function down(): void
    {
        Schema::table('monitoring_records', function (Blueprint $table) {
            $table->dropColumn(['before_photo_url', 'before_photo_public_id']);
        });
    }
};
