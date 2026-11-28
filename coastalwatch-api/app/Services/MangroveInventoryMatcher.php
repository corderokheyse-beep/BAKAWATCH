<?php

namespace App\Services;

use App\Models\MangroveSpecies;

class MangroveInventoryMatcher
{
    public function matches(string $inventoryName, MangroveSpecies $species): bool
    {
        $inventoryNames = array_merge(
            [$inventoryName],
            preg_split('/[\/,;|]+/u', $inventoryName) ?: [],
        );
        $speciesNames = array_map(
            fn (string $name) => $this->normalize($name),
            $this->speciesNames($species),
        );

        foreach ($inventoryNames as $name) {
            if (in_array($this->normalize($name), $speciesNames, true)) {
                return true;
            }
        }

        return false;
    }

    public function queryNamesFor(MangroveSpecies $species): array
    {
        $names = [];
        foreach ($this->speciesNames($species) as $name) {
            $names[] = mb_strtolower(trim($name));
            $normalized = $this->normalize($name);

            if (preg_match('/^bakaw(bato|babae)$/', $normalized, $matches)) {
                $names[] = "bakauan {$matches[1]}";
                $names[] = "bakhaw {$matches[1]}";
            }

            if ($normalized === 'apiapi') {
                $names[] = 'api-api';
                $names[] = 'api api';
            }
        }

        return array_values(array_unique(array_filter($names)));
    }

    private function speciesNames(MangroveSpecies $species): array
    {
        $localName = trim((string) $species->local_name);

        return array_values(array_filter(array_unique([
            trim((string) $species->scientific_name),
            $localName,
            ...($localName !== ''
                ? (preg_split('/[\/,;|]+/u', $localName) ?: [])
                : []),
        ])));
    }

    private function normalize(string $name): string
    {
        $name = mb_strtolower(trim($name));
        $name = preg_replace('/\b(?:bakauan|bakhaw)\b/u', 'bakaw', $name) ?? $name;
        $name = preg_replace('/[^\p{L}\p{N}]+/u', '', $name) ?? $name;

        return $name;
    }
}
