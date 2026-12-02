<?php

test('AdminController, PublicStatsController, and AnalyticsService share totalPlantedTrees alignment', function () {
    $analytics = file_get_contents(app_path('Services/AnalyticsService.php'));
    $admin = file_get_contents(app_path('Http/Controllers/Api/AdminController.php'));
    $publicStats = file_get_contents(app_path('Http/Controllers/Api/PublicStatsController.php'));

    expect($analytics)->toContain('public function totalPlantedTrees(')
        ->and($analytics)->toContain('public function inventoryPlantedTrees(')
        ->and($admin)->toContain('totalPlantedTrees()')
        ->and($publicStats)->toContain('totalPlantedTrees()');
});
