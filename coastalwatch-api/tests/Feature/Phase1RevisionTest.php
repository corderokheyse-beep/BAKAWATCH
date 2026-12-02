<?php

use App\Models\Report;
use App\Models\User;
use Illuminate\Http\UploadedFile;

test('report update accepts both new English+Tagalog options (Lumiit) and legacy Tagalog values', function () {
    $menro = (new User())->forceFill([
        'id'    => 99,
        'name'  => 'MENRO Reviewer',
        'email' => 'menro@bakawatch.local',
        'role'  => 'menro',
    ]);

    // Trigger validation only (omitting photos triggers photos validation error,
    // while fields.* rules run on the same validation pass).
    $validPayload = [
        'type'   => 'threat',
        'fields' => [
            'threat_status' => 'Worsened / Destroyed (Lumala / Natuluyan nang nasira)',
            'area_trend'    => 'Reduced (Lumiit)',
            'next_step'     => 'Needs Immediate Action / Escalation (Kailangan ng Agarang Aksyon / Escalation)',
        ],
    ];

    // Confirm field validation passes when photos is present, and fails only if invalid option is supplied.
    $routeReport = new Report(['user_id' => 99, 'status' => 'pending', 'report_type' => 'threat']);
    $routeReport->id = 1;
    app('router')->bind('report', fn () => $routeReport);

    $this->actingAs($menro)
        ->postJson('/api/reports/1/updates', array_merge($validPayload, ['photos' => []]))
        ->assertStatus(422)
        ->assertJsonMissingValidationErrors(['fields.threat_status', 'fields.area_trend', 'fields.next_step']);

    $legacyPayload = [
        'type'   => 'threat',
        'fields' => [
            'threat_status' => 'Walang Pagbabago',
            'area_trend'    => 'Umiit (Reduced)',
            'next_step'     => 'Pwede nang Isara ang Kaso',
        ],
    ];

    $this->actingAs($menro)
        ->postJson('/api/reports/1/updates', array_merge($legacyPayload, ['photos' => []]))
        ->assertStatus(422)
        ->assertJsonMissingValidationErrors(['fields.threat_status', 'fields.area_trend', 'fields.next_step']);

    $invalidPayload = [
        'type'   => 'threat',
        'fields' => [
            'threat_status' => 'Invalid option',
            'area_trend'    => 'Invalid trend',
            'next_step'     => 'Invalid step',
        ],
        'photos' => [UploadedFile::fake()->image('a.jpg')],
    ];

    $this->actingAs($menro)
        ->postJson('/api/reports/1/updates', $invalidPayload)
        ->assertStatus(422)
        ->assertJsonValidationErrors(['fields.threat_status', 'fields.area_trend', 'fields.next_step']);
});
