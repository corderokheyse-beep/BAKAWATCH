<?php
require __DIR__.'/vendor/autoload.php';
$app = require __DIR__.'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

echo "=== NURSERIES ===\n";
foreach (DB::table('nurseries')->get() as $n) {
    echo "ID:{$n->id} | {$n->name} | {$n->location}\n";
}

echo "\n=== RESTORATION SITES ===\n";
foreach (DB::table('restoration_sites')->select('id','name','barangay')->get() as $s) {
    echo "ID:{$s->id} | {$s->name} | barangay:{$s->barangay}\n";
}

echo "\n=== MANGROVE SPECIES (local names) ===\n";
foreach (DB::table('mangrove_species')->select('id','scientific_name','local_name')->get() as $sp) {
    echo "ID:{$sp->id} | {$sp->scientific_name} | local:{$sp->local_name}\n";
}

echo "\n=== EXISTING INVENTORY COUNT ===\n";
echo "seedling_inventories: " . DB::table('seedling_inventories')->count() . "\n";
echo "inventory_movements: "  . DB::table('inventory_movements')->count()  . "\n";
