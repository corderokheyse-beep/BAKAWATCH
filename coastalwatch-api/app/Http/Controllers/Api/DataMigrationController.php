<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

/**
 * DataMigrationController
 * Export all system data as JSON for migration between deployments.
 * Protected by SETUP_SECRET environment variable.
 */
class DataMigrationController extends Controller
{
    private function checkSecret(Request $request): bool
    {
        $secret = env('SETUP_SECRET', '');
        return !empty($secret) && $request->input('secret') === $secret;
    }

    /** Export ALL data from every table as JSON */
    public function export(Request $request): JsonResponse
    {
        if (!$this->checkSecret($request)) {
            return response()->json(['message' => 'Unauthorized.'], 401);
        }

        $tables = [
            'users',
            'restoration_sites',
            'site_areas',
            'mangrove_species',
            'restoration_site_species',
            'plantation_records',
            'monitoring_records',
            'ecosystem_records',
            'site_photos',
            'seedling_inventories',
            'inventory_movements',
            'nurseries',
            'planting_events',
            'event_registrations',
            'plantation_event_requests',
            'reports',
            'report_updates',
            'report_status_history',
            'generated_reports',
            'articles',
            'announcements',
            'settings',
            'activity_logs',
            'notifications',
        ];

        $data = [];
        $counts = [];

        foreach ($tables as $table) {
            try {
                $rows = DB::table($table)->get()->toArray();
                // Convert stdClass objects to arrays
                $data[$table] = array_map(fn($r) => (array) $r, $rows);
                $counts[$table] = count($rows);
            } catch (\Exception $e) {
                $data[$table] = [];
                $counts[$table] = 0;
            }
        }

        return response()->json([
            'exported_at' => now()->toISOString(),
            'counts'      => $counts,
            'data'        => $data,
        ]);
    }

    /** Import data exported from another deployment */
    public function import(Request $request): JsonResponse
    {
        if (!$this->checkSecret($request)) {
            return response()->json(['message' => 'Unauthorized.'], 401);
        }

        $data = $request->input('data');
        if (empty($data)) {
            return response()->json(['message' => 'No data provided.'], 422);
        }

        // Import order matters for foreign key constraints
        $importOrder = [
            'users',
            'restoration_sites',
            'mangrove_species',
            'restoration_site_species',
            'site_areas',
            'nurseries',
            'plantation_records',
            'monitoring_records',
            'ecosystem_records',
            'site_photos',
            'seedling_inventories',
            'inventory_movements',
            'planting_events',
            'event_registrations',
            'plantation_event_requests',
            'reports',
            'report_updates',
            'report_status_history',
            'generated_reports',
            'articles',
            'announcements',
            'settings',
            'activity_logs',
        ];

        $results = [];

        // Disable foreign key checks during import
        DB::statement('SET session_replication_role = replica;');

        foreach ($importOrder as $table) {
            if (empty($data[$table])) {
                $results[$table] = ['skipped' => true, 'count' => 0];
                continue;
            }

            try {
                $rows = $data[$table];
                $inserted = 0;
                $skipped  = 0;

                foreach ($rows as $row) {
                    try {
                        // Skip if record already exists (by id)
                        if (isset($row['id']) && DB::table($table)->where('id', $row['id'])->exists()) {
                            // Update instead of insert
                            DB::table($table)->where('id', $row['id'])->update($row);
                            $inserted++;
                        } else {
                            DB::table($table)->insert($row);
                            $inserted++;
                        }
                    } catch (\Exception $e) {
                        $skipped++;
                    }
                }

                $results[$table] = [
                    'inserted' => $inserted,
                    'skipped'  => $skipped,
                    'total'    => count($rows),
                ];
            } catch (\Exception $e) {
                $results[$table] = ['error' => $e->getMessage()];
            }
        }

        // Re-enable foreign key checks
        DB::statement('SET session_replication_role = DEFAULT;');

        return response()->json([
            'message'     => 'Import completed.',
            'imported_at' => now()->toISOString(),
            'results'     => $results,
        ]);
    }

    /** Export only inventory-related data */
    public function exportInventory(Request $request): JsonResponse
    {
        if (!$this->checkSecret($request)) {
            return response()->json(['message' => 'Unauthorized.'], 401);
        }

        $data = [
            'seedling_inventories' => array_map(
                fn($r) => (array) $r,
                DB::table('seedling_inventories')->get()->toArray()
            ),
            'inventory_movements'  => array_map(
                fn($r) => (array) $r,
                DB::table('inventory_movements')->get()->toArray()
            ),
            'nurseries'            => array_map(
                fn($r) => (array) $r,
                DB::table('nurseries')->get()->toArray()
            ),
        ];

        return response()->json([
            'exported_at' => now()->toISOString(),
            'counts'      => array_map('count', $data),
            'data'        => $data,
        ]);
    }
}

