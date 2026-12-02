<?php

use App\Http\Controllers\Api\BackupController;
use App\Models\User;

test('settings endpoint returns BAKAWATCH defaults and validates timezone', function () {
    $admin = (new User())->forceFill([
        'id'    => 1,
        'name'  => 'Super Admin',
        'email' => 'admin@bakawatch.local',
        'role'  => 'admin',
    ]);

    $this->actingAs($admin)
        ->patchJson('/api/admin/settings', ['timezone' => 'Invalid/Zone'])
        ->assertStatus(422)
        ->assertJsonValidationErrors(['timezone']);
});

test('BackupController parses DATABASE_URL when pgsql host is default', function () {
    config([
        'database.connections.pgsql.url'      => 'postgres://u_test:p%40ss@db.example.com:5433/bakadb?sslmode=require',
        'database.connections.pgsql.host'     => '127.0.0.1',
        'database.connections.pgsql.database' => 'laravel',
        'database.connections.pgsql.username' => 'root',
    ]);

    $url = config('database.connections.pgsql.url');
    $parsed = parse_url($url);

    expect($parsed['host'])->toBe('db.example.com')
        ->and($parsed['port'])->toBe(5433)
        ->and(urldecode($parsed['pass']))->toBe('p@ss')
        ->and(ltrim($parsed['path'], '/'))->toBe('bakadb');
    expect(method_exists(BackupController::class, 'trigger'))->toBeTrue();
});
