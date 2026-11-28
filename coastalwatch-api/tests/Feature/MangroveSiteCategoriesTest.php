<?php

use App\Models\RestorationSite;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

test('all mangrove site categories are accepted and returned by the sites endpoint', function () {
    $admin = User::factory()->create(['role' => 'admin']);
    $categories = [
        'protected_area',
        'planting_site',
        'identified_mangrove_area',
    ];

    foreach ($categories as $index => $category) {
        $this->actingAs($admin)
            ->postJson('/api/sites', [
                'name' => "Category Test Site {$index}",
                'barangay' => "Category Test {$index}",
                'status' => 'active',
                'site_type' => $category,
            ])
            ->assertCreated()
            ->assertJsonPath('site_type', $category);
    }

    expect(RestorationSite::count())->toBe(3);

    $this->getJson('/api/sites')
        ->assertOk()
        ->assertJsonCount(3)
        ->assertJsonFragment(['site_type' => 'protected_area'])
        ->assertJsonFragment(['site_type' => 'planting_site'])
        ->assertJsonFragment(['site_type' => 'identified_mangrove_area']);
});
