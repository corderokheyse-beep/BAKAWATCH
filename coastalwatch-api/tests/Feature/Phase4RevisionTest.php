<?php

test('coastal site pins migration uses Gloria eastern shoreline longitudes', function () {
    $migration = file_get_contents(database_path('migrations/2026_12_03_000002_move_gloria_site_pins_to_coastline.php'));
    expect($migration)->toContain("'Agsalin'")
        ->and($migration)->toContain('121.4842000')
        ->and($migration)->toContain('121.4880000')
        ->and($migration)->toContain('121.4912000');
});

test('PublicStatsController returns support_email and bantay_bakawans with Marlon Catipon fallback', function () {
    $source = file_get_contents(app_path('Http/Controllers/Api/PublicStatsController.php'));
    expect($source)->toContain("'support_email'")
        ->and($source)->toContain("'bantay_bakawans'")
        ->and($source)->toContain('Marlon Catipon')
        ->and($source)->toContain('099787554332');
});
