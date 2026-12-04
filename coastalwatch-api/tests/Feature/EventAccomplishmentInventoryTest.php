<?php

use App\Models\EventAccomplishmentReport;
use App\Models\InventoryMovement;
use App\Models\MangroveSpecies;
use App\Models\PlantingEvent;
use App\Models\RestorationSite;
use App\Models\SeedlingInventory;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

test('event accomplishments deduct planted seedlings once from available inventory', function () {
    Storage::fake('public');

    $menro = User::factory()->create(['role' => 'menro']);
    $fieldWorker = User::factory()->create(['role' => 'field_worker']);
    $site = RestorationSite::create([
        'created_by' => $menro->id,
        'assigned_to' => $fieldWorker->id,
        'name' => 'Inventory Test Site',
        'status' => 'active',
    ]);
    $event = PlantingEvent::create([
        'restoration_site_id' => $site->id,
        'created_by' => $menro->id,
        'name' => 'Inventory Test Planting',
        'scheduled_at' => now()->subDay(),
        'location_name' => $site->name,
        'max_volunteers' => 10,
        'status' => 'completed',
    ]);
    $species = MangroveSpecies::create([
        'scientific_name' => 'Avicennia marina',
        'local_name' => 'Api-api',
        'is_active' => true,
    ]);
    $inventory = SeedlingInventory::create([
        'restoration_site_id' => $site->id,
        'recorded_by' => $menro->id,
        'species_name' => $species->scientific_name,
        'source_nursery' => 'Test nursery',
        'date_received' => now()->subDays(10)->toDateString(),
        'beginning_stock' => 0,
        'quantity_received' => 10,
        'quantity_planted' => 0,
        'quantity_damaged' => 0,
        'stage' => 'seedling',
    ]);

    $url = "/api/events/{$event->id}/accomplishments";
    $payload = [
        'mangrove_species_id' => $species->id,
        'seedlings_planted' => 3,
        'volunteers_present' => 5,
        'photos' => [UploadedFile::fake()->image('baseline.jpg')],
    ];

    $this->actingAs($fieldWorker)
        ->post($url, $payload, ['Accept' => 'application/json'])
        ->assertCreated();

    expect(EventAccomplishmentReport::where('planting_event_id', $event->id)->count())->toBe(1)
        ->and(InventoryMovement::where('seedling_inventory_id', $inventory->id)->where('type', 'planted_out')->sum('quantity'))->toBe(-3);

    $this->getJson('/api/seedlings/availability')
        ->assertOk()
        ->assertJsonPath('0.total_remaining', 7);
    $this->actingAs($menro)
        ->getJson('/api/seedlings/summary')
        ->assertOk()
        ->assertJsonPath('0.total_remaining', 7);

    $this->actingAs($fieldWorker)
        ->postJson($url, [])
        ->assertStatus(409);

    expect(InventoryMovement::where('seedling_inventory_id', $inventory->id)->where('type', 'planted_out')->sum('quantity'))->toBe(-3);

    $secondEvent = PlantingEvent::create([
        'restoration_site_id' => $site->id,
        'created_by' => $menro->id,
        'name' => 'Past Event Exceeding Remaining Stock',
        'scheduled_at' => now()->subDay(),
        'location_name' => $site->name,
        'max_volunteers' => 10,
        'status' => 'completed',
    ]);
    $this->actingAs($fieldWorker)
        ->post("/api/events/{$secondEvent->id}/accomplishments", array_merge($payload, [
            'seedlings_planted' => 8,
            'photos' => [UploadedFile::fake()->image('past-event-exceeding-stock.jpg')],
        ]), ['Accept' => 'application/json'])
        ->assertCreated();

    expect(EventAccomplishmentReport::where('planting_event_id', $secondEvent->id)->value('seedlings_planted'))->toBe(8)
        ->and(InventoryMovement::where('seedling_inventory_id', $inventory->id)->where('type', 'planted_out')->sum('quantity'))->toBe(-10);

    $this->getJson('/api/seedlings/availability')
        ->assertOk()
        ->assertJsonPath('0.total_remaining', 0);

    $untrackedSpecies = MangroveSpecies::create([
        'scientific_name' => 'Acanthus volubilis',
        'local_name' => 'Laguilay',
        'is_active' => true,
    ]);
    $thirdEvent = PlantingEvent::create([
        'restoration_site_id' => $site->id,
        'created_by' => $menro->id,
        'name' => 'Multi-Species Past Event Without Inventory',
        'scheduled_at' => now()->subDay(),
        'location_name' => $site->name,
        'max_volunteers' => 15,
        'status' => 'completed',
    ]);
    $this->actingAs($fieldWorker)
        ->post("/api/events/{$thirdEvent->id}/accomplishments", [
            'plantings' => [
                ['mangrove_species_id' => $species->id, 'seedlings_planted' => 25],
                ['mangrove_species_id' => $untrackedSpecies->id, 'seedlings_planted' => 40],
            ],
            'volunteers_present' => 12,
            'photos' => [UploadedFile::fake()->image('multi-species.jpg')],
        ], ['Accept' => 'application/json'])
        ->assertCreated()
        ->assertJsonPath('report.seedlings_planted', 65);

    $thirdReport = EventAccomplishmentReport::where('planting_event_id', $thirdEvent->id)->first();
    expect($thirdReport)->not->toBeNull()
        ->and($thirdReport->plantings)->toHaveCount(2);
});

test('seedling summary returns numeric totals for multiple species', function () {
    $menro = User::factory()->create(['role' => 'menro']);
    $site = RestorationSite::create([
        'created_by' => $menro->id,
        'name' => 'Summary Test Site',
        'status' => 'active',
    ]);

    foreach ([
        ['Avicennia marina', 20, 5, 2],
        ['Rhizophora mucronata', 10, 3, 1],
    ] as [$species, $received, $planted, $damaged]) {
        SeedlingInventory::create([
            'restoration_site_id' => $site->id,
            'recorded_by' => $menro->id,
            'species_name' => $species,
            'source_nursery' => 'Test nursery',
            'date_received' => now()->toDateString(),
            'beginning_stock' => 0,
            'quantity_received' => $received,
            'quantity_planted' => $planted,
            'quantity_damaged' => $damaged,
            'stage' => 'seedling',
        ]);
    }

    $rows = $this->actingAs($menro)->getJson('/api/seedlings/summary')
        ->assertOk()
        ->json();

    expect(count($rows))->toBe(2)
        ->and(array_sum(array_column($rows, 'total_received')))->toBe(30)
        ->and(array_sum(array_column($rows, 'total_planted')))->toBe(8)
        ->and(array_sum(array_column($rows, 'total_damaged')))->toBe(3)
        ->and(array_sum(array_column($rows, 'total_remaining')))->toBe(19)
        ->and(collect($rows)->every(fn ($row) => is_int($row['total_planted']) && is_int($row['total_remaining'])))->toBeTrue();
});
