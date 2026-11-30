<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Artisan;

/**
 * SetupController — one-time production setup endpoint.
 * Requires SETUP_SECRET env variable to be set.
 * Call: POST /api/setup/fix-roles  with body: { "secret": "your_secret" }
 */
class SetupController extends Controller
{
    public function fixRoles(Request $request): JsonResponse
    {
        // Verify secret key
        $secret = env('SETUP_SECRET', '');
        if (empty($secret) || $request->input('secret') !== $secret) {
            return response()->json(['message' => 'Unauthorized.'], 401);
        }

        $accounts = [
            [
                'email'    => 'admin@menrogloria.gov.ph',
                'name'     => 'Super Admin',
                'role'     => 'admin',
                'password' => 'Admin@1234',
            ],
            [
                'email'    => 'menro@menrogloria.gov.ph',
                'name'     => 'Maria Santos',
                'role'     => 'menro',
                'password' => 'Menro@1234',
            ],
            [
                'email'    => 'staff@menrogloria.gov.ph',
                'name'     => 'Staff User',
                'role'     => 'staff',
                'password' => 'Staff@1234',
            ],
            [
                'email'    => 'fieldworker@menrogloria.gov.ph',
                'name'     => 'Pedro Dela Cruz',
                'role'     => 'field_worker',
                'password' => 'Field@1234',
            ],
            [
                'email'    => 'volunteer@menrogloria.gov.ph',
                'name'     => 'Ana Lim',
                'role'     => 'volunteer',
                'password' => 'Volunteer@1234',
            ],
            [
                'email'    => 'denr@denr.gov.ph',
                'name'     => 'DENR Evaluator',
                'role'     => 'denr',
                'password' => 'Denr@1234',
            ],
            [
                'email'    => 'evaluator@research.ph',
                'name'     => 'Research Evaluator',
                'role'     => 'evaluator',
                'password' => 'Evaluator@1234',
            ],
        ];

        $results = [];

        foreach ($accounts as $account) {
            $existing = DB::table('users')->where('email', $account['email'])->first();

            if ($existing) {
                DB::table('users')->where('email', $account['email'])->update([
                    'role'              => $account['role'],
                    'name'              => $account['name'],
                    'password'          => Hash::make($account['password']),
                    'is_active'         => true,
                    'email_verified_at' => now(),
                    'updated_at'        => now(),
                ]);
                $results[] = ['status' => 'updated', 'email' => $account['email'], 'role' => $account['role']];
            } else {
                DB::table('users')->insert([
                    'name'              => $account['name'],
                    'email'             => $account['email'],
                    'password'          => Hash::make($account['password']),
                    'role'              => $account['role'],
                    'is_active'         => true,
                    'email_verified_at' => now(),
                    'created_at'        => now(),
                    'updated_at'        => now(),
                ]);
                $results[] = ['status' => 'created', 'email' => $account['email'], 'role' => $account['role']];
            }
        }

        // Also run migrations to ensure all tables exist
        try {
            Artisan::call('migrate', ['--force' => true]);
            $migrateOutput = Artisan::output();
        } catch (\Exception $e) {
            $migrateOutput = 'Migration error: ' . $e->getMessage();
        }

        return response()->json([
            'message'          => 'User roles fixed successfully.',
            'users'            => $results,
            'migration_output' => $migrateOutput,
            'credentials'      => [
                ['role' => 'admin',        'email' => 'admin@menrogloria.gov.ph',    'password' => 'Admin@1234'],
                ['role' => 'menro',        'email' => 'menro@menrogloria.gov.ph',    'password' => 'Menro@1234'],
                ['role' => 'staff',        'email' => 'staff@menrogloria.gov.ph',    'password' => 'Staff@1234'],
                ['role' => 'field_worker', 'email' => 'fieldworker@menrogloria.gov.ph', 'password' => 'Field@1234'],
                ['role' => 'volunteer',    'email' => 'volunteer@menrogloria.gov.ph', 'password' => 'Volunteer@1234'],
            ],
        ]);
    }

    public function runMigrations(Request $request): JsonResponse
    {
        $secret = env('SETUP_SECRET', '');
        if (empty($secret) || $request->input('secret') !== $secret) {
            return response()->json(['message' => 'Unauthorized.'], 401);
        }

        try {
            Artisan::call('migrate', ['--force' => true]);
            $output = Artisan::output();

            Artisan::call('db:seed', [
                '--class' => 'FixUserRolesSeeder',
                '--force' => true,
            ]);
            $seedOutput = Artisan::output();
        } catch (\Exception $e) {
            return response()->json(['error' => $e->getMessage()], 500);
        }

        return response()->json([
            'migrate' => $output,
            'seed'    => $seedOutput,
            'message' => 'Migrations and seeder ran successfully.',
        ]);
    }

    public function seedInventory(Request $request): JsonResponse
    {
        $secret = env('SETUP_SECRET', '');
        if (empty($secret) || $request->input('secret') !== $secret) {
            return response()->json(['message' => 'Unauthorized.'], 401);
        }

        try {
            Artisan::call('migrate', ['--force' => true]);
            $migrateOutput = Artisan::output();

            Artisan::call('db:seed', [
                '--class' => 'InventoryDataSeeder',
                '--force' => true,
            ]);
            $seedOutput = Artisan::output();
        } catch (\Exception $e) {
            return response()->json(['error' => $e->getMessage()], 500);
        }

        return response()->json([
            'message'          => 'Inventory data seeded successfully (11 months, Jan–Nov 2024).',
            'migration_output' => $migrateOutput,
            'seed_output'      => $seedOutput,
        ]);
    }

    public function checkSchema(Request $request): JsonResponse
    {
        $secret = env('SETUP_SECRET', '');
        if (empty($secret) || $request->input('secret') !== $secret) {
            return response()->json(['message' => 'Unauthorized.'], 401);
        }

        $invCols = DB::select("
            SELECT column_name, data_type
            FROM information_schema.columns
            WHERE table_name = 'seedling_inventories'
            ORDER BY ordinal_position
        ");

        $movCols = DB::select("
            SELECT column_name, data_type
            FROM information_schema.columns
            WHERE table_name = 'inventory_movements'
            ORDER BY ordinal_position
        ");

        $nurseryTables = DB::select("
            SELECT table_name
            FROM information_schema.tables
            WHERE table_schema = 'public' AND table_name LIKE '%nurser%'
        ");

        return response()->json([
            'seedling_inventories' => $invCols,
            'inventory_movements'  => $movCols,
            'nursery_tables'       => $nurseryTables,
        ]);
    }
}
