<?php

use App\Models\MangroveSpecies;
use App\Models\MonitoringRecord;
use App\Models\PlantationRecord;
use App\Models\RestorationSite;
use App\Models\SeedlingInventory;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

test('public stats returns live trees_planted count matching per-site analytics sum', function () {
    $menro = User::factory()->create(['role' => 'menro']);
    $siteA = RestorationSite::create([
        'created_by' => $menro->id,
        'name' => 'Site A (Inventory)',
        'status' => 'active',
        'area_hectares' => 12.5,
    ]);
    $siteB = RestorationSite::create([
        'created_by' => $menro->id,
        'name' => 'Site B (Plantation)',
        'status' => 'active',
        'area_hectares' => 8.0,
    ]);

    SeedlingInventory::create([
        'restoration_site_id' => $siteA->id,
        'recorded_by' => $menro->id,
        'species_name' => 'Rhizophora apiculata',
        'source_nursery' => 'MENRO Nursery',
        'date_received' => now()->subDays(10)->toDateString(),
        'beginning_stock' => 0,
        'quantity_received' => 500,
        'quantity_planted' => 481,
        'quantity_damaged' => 0,
        'stage' => 'seedling',
    ]);

    $this->getJson('/api/public/stats')
        ->assertOk()
        ->assertJsonPath('trees_planted', 481);

    $recordB = PlantationRecord::create([
        'restoration_site_id' => $siteB->id,
        'submitted_by' => $menro->id,
        'species_name' => 'Avicennia marina',
        'seedlings_planted' => 208,
        'date_planted' => now()->toDateString(),
        'latitude' => 12.97,
        'longitude' => 121.49,
    ]);

    MonitoringRecord::create([
        'plantation_record_id' => $recordB->id,
        'submitted_by' => $menro->id,
        'monitoring_date' => now()->toDateString(),
        'height_cm' => 45.0,
        'diameter_cm' => 2.1,
        'growth_stage' => 'seedling',
        'survival_status' => 'alive',
        'survived_count' => 203,
        'dead_count' => 5,
        'latitude' => 12.97,
        'longitude' => 121.49,
    ]);

    $species1 = MangroveSpecies::create(['scientific_name' => 'Rhizophora apiculata', 'local_name' => 'Bakhaw Lalake', 'is_active' => true]);
    $species2 = MangroveSpecies::create(['scientific_name' => 'Avicennia marina', 'local_name' => 'Bungalon', 'is_active' => true]);
    $siteA->speciesList()->sync([$species1->id, $species2->id]);
    $siteB->speciesList()->sync([$species2->id]);

    $this->getJson('/api/public/stats')
        ->assertOk()
        ->assertJsonPath('trees_planted', 689)
        ->assertJsonPath('species_monitored', 2)
        ->assertJsonPath('survival_rate', 97.6);
});
