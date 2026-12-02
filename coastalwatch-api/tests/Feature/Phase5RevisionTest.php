<?php

test('plantation record update and destroy routes and controller methods exist', function () {
    $routes = file_get_contents(base_path('routes/api.php'));
    $controller = file_get_contents(app_path('Http/Controllers/Api/PlantationRecordController.php'));

    expect($routes)->toContain("Route::put('/plantation-records/{plantationRecord}', [PlantationRecordController::class, 'update'])")
        ->and($routes)->toContain("Route::delete('/plantation-records/{plantationRecord}', [PlantationRecordController::class, 'destroy'])")
        ->and($controller)->toContain('public function update(')
        ->and($controller)->toContain('public function destroy(');
});
