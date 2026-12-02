<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class MangroveMLService
{
    private string $baseUrl;

    public function __construct()
    {
        $configured = trim((string) config('services.ml.url', ''));
        $this->baseUrl = rtrim($configured !== '' ? $configured : 'https://bakawatch-ml-xgwt.onrender.com', '/');
    }

    /**
     * Send an image to the ML service and return the analysis result.
     *
     * Returns an array with keys:
     *   - condition   (string)  e.g. "Healthy", "Stressed", "Diseased", "Dead"
     *   - species     (string)  e.g. "Rhizophora apiculata"
     *   - confidence  (float)   0–100
     *
     * Returns null if the service is unavailable or the image cannot be analysed.
     */
    public function analyze(UploadedFile $image, int $timeoutSeconds = 90): ?array
    {
        $this->wakeUpIfCold($timeoutSeconds);

        $bytes = file_get_contents($image->getRealPath());
        $name  = $image->getClientOriginalName() ?: 'photo.jpg';
        $maxAttempts = $timeoutSeconds >= 30 ? 2 : 1;

        for ($attempt = 0; $attempt < $maxAttempts; $attempt++) {
            try {
                $response = Http::connectTimeout(min(30, $timeoutSeconds))
                    ->timeout($timeoutSeconds)
                    ->attach('file', $bytes, $name)
                    ->post("{$this->baseUrl}/predict");

                if ($response->successful()) {
                    // Return the full ML response — includes species, local_name, family,
                    // description, confidence, condition, and all_predictions
                    return $response->json();
                }

                Log::warning('MangroveMLService: non-200 response', [
                    'status'  => $response->status(),
                    'attempt' => $attempt + 1,
                    'body'    => $response->body(),
                ]);

                if ($attempt + 1 < $maxAttempts && in_array($response->status(), [502, 503, 504], true)) {
                    sleep(1);
                    continue;
                }
                break;
            } catch (\Exception $e) {
                Log::warning('MangroveMLService: request failed — ' . $e->getMessage());
                if ($attempt + 1 < $maxAttempts) {
                    sleep(1);
                    continue;
                }
            }
        }

        return null;
    }

    /**
     * Analyze one or more photos of the same mangrove specimen together.
     * Falls back to single-image /predict only if /predict-multi is unsupported (404/405/501).
     *
     * @param  UploadedFile[]  $images
     */
    public function analyzeMultiple(array $images, int $timeoutSeconds = 90): ?array
    {
        $images = array_values(array_filter($images, fn ($f) => $f instanceof UploadedFile));
        if (empty($images)) {
            return null;
        }
        if (count($images) === 1) {
            return $this->analyze($images[0], $timeoutSeconds);
        }

        $this->wakeUpIfCold($timeoutSeconds);

        $maxAttempts = $timeoutSeconds >= 30 ? 2 : 1;
        for ($attempt = 0; $attempt < $maxAttempts; $attempt++) {
            try {
                $request = Http::connectTimeout(min(30, $timeoutSeconds))->timeout($timeoutSeconds);
                foreach (array_slice($images, 0, 5) as $idx => $image) {
                    $request = $request->attach(
                        'files',
                        file_get_contents($image->getRealPath()),
                        $image->getClientOriginalName() ?: "photo_{$idx}.jpg"
                    );
                }

                $response = $request->post("{$this->baseUrl}/predict-multi");
                if ($response->successful()) {
                    return $response->json();
                }

                Log::warning('MangroveMLService: /predict-multi non-200 response', [
                    'status'  => $response->status(),
                    'attempt' => $attempt + 1,
                ]);

                // Only fall back to /predict if /predict-multi doesn't exist on the ML service.
                if (in_array($response->status(), [404, 405, 501], true)) {
                    return $this->analyze($images[0], $timeoutSeconds);
                }

                if ($attempt + 1 < $maxAttempts && in_array($response->status(), [502, 503, 504], true)) {
                    sleep(1);
                    continue;
                }

                return null;
            } catch (\Exception $e) {
                Log::warning('MangroveMLService: /predict-multi failed — ' . $e->getMessage());
                if ($attempt + 1 < $maxAttempts) {
                    sleep(1);
                    continue;
                }

                return null;
            }
        }

        return null;
    }

    /**
     * Check whether the ML service is reachable.
     */
    public function isAvailable(): bool
    {
        try {
            return Http::timeout(3)->get("{$this->baseUrl}/")->successful();
        } catch (\Exception) {
            return false;
        }
    }

    private function wakeUpIfCold(int $timeoutSeconds): void
    {
        if ($timeoutSeconds < 30) {
            return;
        }
        try {
            Http::connectTimeout(5)->timeout(5)->get("{$this->baseUrl}/")->successful();
        } catch (\Exception) {
            // Ignore wake-up failure — proceed with main request
        }
    }
}
