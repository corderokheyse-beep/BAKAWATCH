<?php

use App\Models\PlantationRecord;
use App\Models\RestorationSite;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

test('public stats returns live trees_planted count without stale cache', function () {
    $menro = User::factory()->create(['role' => 'menro']);
    $site = RestorationSite::create([
        'created_by' => $menro->id,
        'name' => 'Public Stats Site',
        'status' => 'active',
        'area_hectares' => 12.5,
    ]);

    PlantationRecord::create([
        'restoration_site_id' => $site->id,
        'submitted_by' => $menro->id,
        'species_name' => 'Rhizophora apiculata',
        'seedlings_planted' => 481,
        'date_planted' => now()->subDay()->toDateString(),
        'latitude' => 12.97,
        'longitude' => 121.49,
    ]);

    $this->getJson('/api/public/stats')
        ->assertOk()
        ->assertJsonPath('trees_planted', 481);

    PlantationRecord::create([
        'restoration_site_id' => $site->id,
        'submitted_by' => $menro->id,
        'species_name' => 'Avicennia marina',
        'seedlings_planted' => 67,
        'date_planted' => now()->toDateString(),
        'latitude' => 12.97,
        'longitude' => 121.49,
    ]);

    $this->getJson('/api/public/stats')
        ->assertOk()
        ->assertJsonPath('trees_planted', 548);
});
