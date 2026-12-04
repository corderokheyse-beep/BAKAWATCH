<?php

use App\Models\Report;
use App\Models\User;
use App\Services\ReportService;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

test('threat monitoring reports, admin threat list, and threat counts exclude event accomplishment reports', function () {
    $admin = User::factory()->create(['role' => 'admin']);
    $worker = User::factory()->create(['role' => 'field_worker']);

    $threatReport = Report::create([
        'user_id' => $worker->id,
        'title' => 'Illegal Cutting Near Shore',
        'description' => 'Several cut mangrove trunks observed.',
        'latitude' => 12.97,
        'longitude' => 121.49,
        'location_name' => 'Brgy. Tambong',
        'category' => 'damage',
        'threat_type' => 'illegal_cutting',
        'status' => 'pending',
        'severity' => 'high',
    ]);

    $accomplishmentReport = Report::create([
        'user_id' => $worker->id,
        'title' => 'Event Accomplishment Report: Youth-Led Coastal Clean-Up',
        'description' => 'Day 0 baseline.',
        'latitude' => 12.97,
        'longitude' => 121.49,
        'location_name' => 'Brgy. Tambong',
        'category' => 'restoration',
        'report_type' => 'event_accomplishment',
        'status' => 'resolved',
        'severity' => 'low',
    ]);

    $today = now()->toDateString();
    $threatMonitoring = app(ReportService::class)->generateThreatMonitoring($today, $today);

    expect($threatMonitoring['counts']['total'])->toBe(1)
        ->and(collect($threatMonitoring['cases'])->pluck('id')->all())->toBe([$threatReport->id]);

    $this->actingAs($admin)
        ->getJson('/api/admin/threat-reports')
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $threatReport->id);

    $this->actingAs($admin)
        ->getJson('/api/admin/threat-reports?category=event_accomplishment')
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $accomplishmentReport->id);

    $this->actingAs($admin)
        ->postJson('/api/reports/generate', [
            'report_type' => 'threat_monitoring',
            'date_from' => $today,
            'date_to' => $today,
        ])
        ->assertOk()
        ->assertJsonPath('report.counts.total', 1)
        ->assertJsonPath('report.cases.0.id', $threatReport->id);

    expect(Report::excludingAccomplishments()->count())->toBe(1);
});
