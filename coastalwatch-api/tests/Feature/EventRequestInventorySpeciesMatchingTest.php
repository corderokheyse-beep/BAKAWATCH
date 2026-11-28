<?php

use App\Models\MangroveSpecies;
use App\Models\RestorationSite;
use App\Models\SeedlingInventory;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;

uses(RefreshDatabase::class);

test('inventory local names map to target species and shared stock cannot be counted twice', function () {
    Notification::fake();

    $menro = User::factory()->create(['role' => 'menro']);
    $site = RestorationSite::create([
        'created_by' => $menro->id,
        'name' => 'Tambong Mangrove Planting Site',
        'barangay' => 'Tambong',
        'status' => 'active',
    ]);
    $avicenniaAlba = MangroveSpecies::create([
        'scientific_name' => 'Avicennia alba',
        'local_name' => 'Bungalon / Apiapi / Miapi',
        'is_active' => true,
    ]);
    $avicenniaMarina = MangroveSpecies::create([
        'scientific_name' => 'Avicennia marina',
        'local_name' => 'Bungalon / Apiapi / Miapi',
        'is_active' => true,
    ]);

    SeedlingInventory::create([
        'restoration_site_id' => $site->id,
        'recorded_by' => $menro->id,
        'species_name' => 'Bungalon',
        'source_nursery' => 'Gloria Municipal Nursery',
        'date_received' => now()->toDateString(),
        'beginning_stock' => 0,
        'quantity_received' => 10,
        'quantity_planted' => 0,
        'quantity_damaged' => 0,
        'stage' => 'seedling',
    ]);
    SeedlingInventory::create([
        'restoration_site_id' => $site->id,
        'recorded_by' => $menro->id,
        'species_name' => 'Api-api',
        'source_nursery' => 'Gloria Municipal Nursery',
        'date_received' => now()->toDateString(),
        'beginning_stock' => 0,
        'quantity_received' => 3,
        'quantity_planted' => 0,
        'quantity_damaged' => 0,
        'stage' => 'seedling',
    ]);

    $this->getJson("/api/seedlings/availability?restoration_site_id={$site->id}")
        ->assertOk()
        ->assertJsonPath('0.eligible_remaining', 10)
        ->assertJsonPath('0.mangrove_species_ids', [$avicenniaAlba->id, $avicenniaMarina->id])
        ->assertJsonPath('1.eligible_remaining', 3)
        ->assertJsonPath('1.mangrove_species_ids', [$avicenniaAlba->id, $avicenniaMarina->id]);

    $request = [
        'organization_name' => 'Coastal Planting Group',
        'contact_person' => 'Test Contact',
        'contact_email' => 'planting@example.test',
        'contact_phone' => '09123456789',
        'contact_address' => $site->name,
        'event_name' => 'Tambong Planting',
        'preferred_date' => now()->addDays(5)->toDateString(),
        'preferred_restoration_site_id' => $site->id,
        'seedling_quantities' => [
            $avicenniaAlba->id => 7,
            $avicenniaMarina->id => 7,
        ],
        'expected_participants' => 10,
    ];

    $this->postJson('/api/event-requests', $request)
        ->assertUnprocessable()
        ->assertJsonValidationErrors(["seedling_quantities.{$avicenniaMarina->id}"]);

    $request['seedling_quantities'][$avicenniaMarina->id] = 6;
    $this->postJson('/api/event-requests', $request)
        ->assertCreated()
        ->assertJsonPath('request.seedlings_requested', 13);
});

test('inventory names using the bakauan spelling match the corresponding local species name', function () {
    Notification::fake();

    $menro = User::factory()->create(['role' => 'menro']);
    $site = RestorationSite::create([
        'created_by' => $menro->id,
        'name' => 'Balete Mangrove Protected Area',
        'barangay' => 'Balete',
        'status' => 'active',
    ]);
    $species = MangroveSpecies::create([
        'scientific_name' => 'Rhizophora stylosa',
        'local_name' => 'Bakhaw bato',
        'is_active' => true,
    ]);

    SeedlingInventory::create([
        'restoration_site_id' => $site->id,
        'recorded_by' => $menro->id,
        'species_name' => 'Bakauan bato',
        'source_nursery' => 'Gloria Municipal Nursery',
        'date_received' => now()->toDateString(),
        'beginning_stock' => 0,
        'quantity_received' => 12,
        'quantity_planted' => 0,
        'quantity_damaged' => 0,
        'stage' => 'seedling',
    ]);

    $this->getJson("/api/seedlings/availability?restoration_site_id={$site->id}")
        ->assertOk()
        ->assertJsonPath('0.eligible_remaining', 12)
        ->assertJsonPath('0.mangrove_species_ids', [$species->id]);

    $this->postJson('/api/event-requests', [
        'organization_name' => 'Coastal Planting Group',
        'contact_person' => 'Test Contact',
        'contact_email' => 'planting@example.test',
        'contact_phone' => '09123456789',
        'contact_address' => $site->name,
        'event_name' => 'Balete Planting',
        'preferred_date' => now()->addDays(5)->toDateString(),
        'preferred_restoration_site_id' => $site->id,
        'seedling_quantities' => [$species->id => 8],
        'expected_participants' => 10,
    ])->assertCreated();
});
