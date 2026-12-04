<?php

use App\Models\MangroveSpecies;
use App\Models\PlantationEventRequest;
use App\Models\RestorationSite;
use App\Models\SeedlingInventory;
use App\Models\User;
use App\Notifications\EventRequestDateTakenNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;

uses(RefreshDatabase::class);

test('multiple participants can request the same date, approving one locks it and notifies other pending requesters', function () {
    Notification::fake();

    $menro = User::factory()->create(['role' => 'menro']);
    $participantA = User::factory()->create(['role' => 'volunteer']);
    $participantB = User::factory()->create(['role' => 'volunteer']);
    $participantC = User::factory()->create(['role' => 'volunteer']);

    $site = RestorationSite::create([
        'created_by' => $menro->id,
        'name' => 'Date Lock Site',
        'status' => 'active',
    ]);
    $species = MangroveSpecies::create([
        'scientific_name' => 'Rhizophora apiculata',
        'local_name' => 'Bakhaw Lalake',
        'is_active' => true,
    ]);
    SeedlingInventory::create([
        'restoration_site_id' => $site->id,
        'recorded_by' => $menro->id,
        'species_name' => $species->scientific_name,
        'source_nursery' => 'MENRO Nursery',
        'date_received' => now()->subDays(5)->toDateString(),
        'beginning_stock' => 0,
        'quantity_received' => 500,
        'quantity_planted' => 0,
        'quantity_damaged' => 0,
        'stage' => 'seedling',
    ]);

    $targetDate = now()->addDays(7)->toDateString();
    $otherDate = now()->addDays(9)->toDateString();

    $basePayload = [
        'organization_name' => 'Coastal Youth',
        'contact_person' => 'Juan Dela Cruz',
        'contact_address' => 'Brgy. Tambong, Gloria',
        'contact_phone' => '09171234567',
        'description' => 'Community mangrove planting',
        'preferred_date' => $targetDate,
        'preferred_restoration_site_id' => $site->id,
        'seedling_quantities' => [$species->id => 20],
        'expected_participants' => 25,
    ];

    // 1. Multiple participants can submit requests for the same pending date.
    $resA = $this->actingAs($participantA)->postJson('/api/event-requests', array_merge($basePayload, [
        'event_name' => 'Group A Planting',
        'contact_email' => $participantA->email,
    ]))->assertCreated();

    $resB = $this->actingAs($participantB)->postJson('/api/event-requests', array_merge($basePayload, [
        'event_name' => 'Group B Planting',
        'contact_email' => $participantB->email,
    ]))->assertCreated();

    $reqAId = $resA->json('request.id');
    $reqBId = $resB->json('request.id');

    // 2. While pending, date is still available.
    $this->getJson('/api/event-requests/unavailable-dates')
        ->assertOk()
        ->assertJsonMissing(['dates' => [$targetDate]]);

    // 3. MENRO approves Group A's request.
    $this->actingAs($menro)->patchJson("/api/event-requests/{$reqAId}/review", [
        'status' => 'approved',
    ])->assertOk();

    // 4. Date is now marked unavailable.
    $this->getJson('/api/event-requests/unavailable-dates')
        ->assertOk()
        ->assertJsonPath('dates.0', $targetDate);

    // 5. Group B is notified that their preferred date was already taken.
    Notification::assertSentTo($participantB, EventRequestDateTakenNotification::class);

    // 6. Approving Group B on the same date is blocked.
    $this->actingAs($menro)->patchJson("/api/event-requests/{$reqBId}/review", [
        'status' => 'approved',
    ])->assertUnprocessable()->assertJsonValidationErrors('preferred_date');

    // 7. New participant C cannot request the already-taken date.
    $this->actingAs($participantC)->postJson('/api/event-requests', array_merge($basePayload, [
        'event_name' => 'Group C Planting',
        'contact_email' => $participantC->email,
    ]))->assertUnprocessable()->assertJsonValidationErrors('preferred_date');

    // 8. Group B can edit their pending request to another available date.
    $this->actingAs($participantB)->putJson("/api/event-requests/{$reqBId}", array_merge($basePayload, [
        'event_name' => 'Group B Rescheduled Planting',
        'contact_email' => $participantB->email,
        'preferred_date' => $otherDate,
    ]))->assertOk();

    expect(PlantationEventRequest::find($reqBId)->preferred_date->toDateString())->toBe($otherDate);
});
