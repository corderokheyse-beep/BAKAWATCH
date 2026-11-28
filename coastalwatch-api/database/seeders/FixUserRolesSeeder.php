<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

/**
 * FixUserRolesSeeder — corrects user roles and passwords in production.
 * Run with: php artisan db:seed --class=FixUserRolesSeeder --force
 */
class FixUserRolesSeeder extends Seeder
{
    public function run(): void
    {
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

        foreach ($accounts as $account) {
            $existing = DB::table('users')->where('email', $account['email'])->first();

            if ($existing) {
                // Update role, name, password, and ensure account is active
                DB::table('users')->where('email', $account['email'])->update([
                    'role'              => $account['role'],
                    'name'              => $account['name'],
                    'password'          => Hash::make($account['password']),
                    'is_active'         => true,
                    'email_verified_at' => now(),
                    'updated_at'        => now(),
                ]);
                $this->command->info("✅ Updated: {$account['email']} → role={$account['role']}");
            } else {
                // Create account if it doesn't exist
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
                $this->command->info("✅ Created: {$account['email']} → role={$account['role']}");
            }
        }

        $this->command->info('');
        $this->command->info('All user roles fixed successfully.');
        $this->command->info('');
        $this->command->table(
            ['Email', 'Role', 'Password'],
            collect($accounts)->map(fn($a) => [
                $a['email'], $a['role'], $a['password']
            ])->toArray()
        );
    }
}
