<?php

use App\Models\MonitoringRecord;
use App\Models\PlantationRecord;
use App\Models\RestorationSite;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

test('admin dashboard aggregates restoration records and chart series across sites', function () {
    $admin = User::factory()->create(['role' => 'admin']);
    $worker = User::factory()->create(['role' => 'field_worker']);
    $firstSite = RestorationSite::create([
        'created_by' => $admin->id,
        'name' => 'Balete Mangrove Protected Area',
        'area_hectares' => 12,
        'planted_hectares' => 3.25,
        'status' => 'active',
    ]);
    $secondSite = RestorationSite::create([
        'created_by' => $admin->id,
        'name' => 'Agsalin Mangrove Planting Site',
        'area_hectares' => 8,
        'planted_hectares' => 1.75,
        'status' => 'active',
    ]);

    $plantations = [
        PlantationRecord::create([
            'restoration_site_id' => $firstSite->id,
            'submitted_by' => $worker->id,
            'species_name' => 'Rhizophora mucronata',
            'date_planted' => now()->toDateString(),
            'latitude' => 12.9,
            'longitude' => 121.5,
        ]),
        PlantationRecord::create([
            'restoration_site_id' => $firstSite->id,
            'submitted_by' => $worker->id,
            'species_name' => 'Rhizophora mucronata',
            'date_planted' => now()->toDateString(),
            'latitude' => 12.9,
            'longitude' => 121.5,
        ]),
        PlantationRecord::create([
            'restoration_site_id' => $secondSite->id,
            'submitted_by' => $worker->id,
            'species_name' => 'Avicennia marina',
            'date_planted' => now()->subMonth()->toDateString(),
            'latitude' => 12.9,
            'longitude' => 121.5,
        ]),
    ];

    foreach ([
        [$plantations[0], 'dead', now()->subDays(2)],
        [$plantations[0], 'alive', now()->subDay()],
        [$plantations[1], 'dead', now()],
    ] as [$plantation, $status, $date]) {
        MonitoringRecord::create([
            'plantation_record_id' => $plantation->id,
            'submitted_by' => $worker->id,
            'monitoring_date' => $date->toDateString(),
            'height_cm' => 20,
            'diameter_cm' => 2,
            'survival_status' => $status,
            'growth_stage' => 'sapling',
            'latitude' => 12.9,
            'longitude' => 121.5,
        ]);
    }

    $analytics = $this->actingAs($admin)
        ->getJson('/api/admin/dashboard')
        ->assertOk()
        ->json('restoration_analytics');

    expect($analytics['total_sites'])->toBe(2)
        ->and($analytics['plantation_records'])->toBe(3)
        ->and($analytics['planted_hectares'])->toEqual(5.0)
        ->and($analytics['monitored_records'])->toBe(2)
        ->and($analytics['survival_rate'])->toBe(33.33)
        ->and($analytics['monitoring_coverage'])->toBe(66.67)
        ->and($analytics['survival_outcomes'])->toBe([
            'alive' => 1,
            'dead' => 1,
            'unmonitored' => 1,
        ])
        ->and(count($analytics['planting_trend']))->toBe(12)
        ->and($analytics['trees_by_site'][0])->toBe([
            'name' => 'Balete Mangrove Protected Area',
            'tree_count' => 2,
        ])
        ->and($analytics['species_distribution'][0])->toBe([
            'species_name' => 'Rhizophora mucronata',
            'count' => 2,
        ]);

    $trend = collect($analytics['planting_trend'])->keyBy('month');
    expect($trend[now()->format('Y-m')]['count'])->toBe(2)
        ->and($trend[now()->subMonth()->format('Y-m')]['count'])->toBe(1);
});

test('admin dashboard returns null survival measures when no plantation records exist', function () {
    $admin = User::factory()->create(['role' => 'admin']);

    $this->actingAs($admin)
        ->getJson('/api/admin/dashboard')
        ->assertOk()
        ->assertJsonPath('restoration_analytics.plantation_records', 0)
        ->assertJsonPath('restoration_analytics.survival_rate', null)
        ->assertJsonPath('restoration_analytics.monitoring_coverage', null)
        ->assertJsonCount(12, 'restoration_analytics.planting_trend');
});

test('MENRO admins can load overall analytics for their dashboard', function () {
    $menro = User::factory()->create(['role' => 'menro']);

    $this->actingAs($menro)
        ->getJson('/api/analytics/overview')
        ->assertOk()
        ->assertJsonPath('total_sites', 0)
        ->assertJsonPath('plantation_records', 0)
        ->assertJsonCount(12, 'planting_trend');
});

test('non-admin users cannot access overall admin restoration analytics', function () {
    $staff = User::factory()->create(['role' => 'staff']);

    $this->actingAs($staff)
        ->getJson('/api/admin/dashboard')
        ->assertForbidden();

    $this->actingAs($staff)
        ->getJson('/api/analytics/overview')
        ->assertForbidden();
});
