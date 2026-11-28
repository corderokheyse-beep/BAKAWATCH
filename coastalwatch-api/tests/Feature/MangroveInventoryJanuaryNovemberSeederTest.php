<?php

use App\Models\InventoryMovement;
use App\Models\SeedlingInventory;
use App\Models\User;
use Database\Seeders\MangroveInventoryJanuaryNovemberSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

test('January to November inventory seeder populates inventory and safely reruns', function () {
    $admin = User::factory()->create([
        'role' => 'admin',
        'is_active' => true,
    ]);

    app(MangroveInventoryJanuaryNovemberSeeder::class)->run();
    app(MangroveInventoryJanuaryNovemberSeeder::class)->run();

    $november = SeedlingInventory::query()
        ->whereDate('date_received', '2026-11-01')
        ->get();

    expect(SeedlingInventory::count())->toBe(55)
        ->and(InventoryMovement::count())->toBe(215)
        ->and($november)->toHaveCount(5)
        ->and($november->sum(fn (SeedlingInventory $entry) => $entry->ending_stock))->toBe(867)
        ->and(SeedlingInventory::where('recorded_by', $admin->id)->count())->toBe(55);

    $this->actingAs($admin)
        ->getJson('/api/seedlings?per_page=100')
        ->assertOk()
        ->assertJsonCount(55, 'data');
});
