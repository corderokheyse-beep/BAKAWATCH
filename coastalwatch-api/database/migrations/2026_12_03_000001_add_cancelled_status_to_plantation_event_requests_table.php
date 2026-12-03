<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $driver = Schema::getConnection()->getDriverName();

        if ($driver === 'pgsql') {
            DB::statement('ALTER TABLE plantation_event_requests DROP CONSTRAINT IF EXISTS plantation_event_requests_status_check');
            DB::statement("ALTER TABLE plantation_event_requests ADD CONSTRAINT plantation_event_requests_status_check CHECK (status::text = ANY (ARRAY['pending', 'approved', 'rejected', 'cancelled']::text[]))");
        } elseif ($driver === 'mysql') {
            DB::statement("ALTER TABLE plantation_event_requests MODIFY COLUMN status ENUM('pending', 'approved', 'rejected', 'cancelled') NOT NULL DEFAULT 'pending'");
        }
    }

    public function down(): void
    {
        $driver = Schema::getConnection()->getDriverName();

        if ($driver === 'pgsql') {
            DB::statement('ALTER TABLE plantation_event_requests DROP CONSTRAINT IF EXISTS plantation_event_requests_status_check');
            DB::statement("ALTER TABLE plantation_event_requests ADD CONSTRAINT plantation_event_requests_status_check CHECK (status::text = ANY (ARRAY['pending', 'approved', 'rejected']::text[]))");
        } elseif ($driver === 'mysql') {
            DB::statement("ALTER TABLE plantation_event_requests MODIFY COLUMN status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending'");
        }
    }
};
