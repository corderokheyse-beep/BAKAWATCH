<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Firebase Cloud Messaging (FCM) v1 HTTP API service.
 *
 * Authentication uses a service account JSON file (OAuth2 / JWT flow).
 * Set FIREBASE_CREDENTIALS in .env to the absolute path of the service
 * account JSON file downloaded from the Firebase console.
 */
class FcmService
{
    private string $projectId = 'bakawatch-9b315';
    private string $fcmEndpoint;

    public function __construct()
    {
        $this->fcmEndpoint = "https://fcm.googleapis.com/v1/projects/{$this->projectId}/messages:send";
    }

    // ── OAuth2 ──────────────────────────────────────────────────────────────

    /**
     * Obtain a valid OAuth2 access token, cached for 50 minutes.
     */
    private function getAccessToken(): ?string
    {
        return Cache::remember('fcm_oauth_token_v5', 3000, function () {
            $credJson = env('FIREBASE_CREDENTIALS_JSON', '');
            $credPath = env('FIREBASE_CREDENTIALS', '');

            // Support three formats:
            // 1. FIREBASE_CREDENTIALS_JSON = raw JSON string (cloud deployments)
            // 2. Individual FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY vars (most reliable for cloud)
            // 3. FIREBASE_CREDENTIALS = absolute path to JSON file (local dev)

            $clientEmail = null;
            $privateKey  = null;
            $tokenUri    = 'https://oauth2.googleapis.com/token';

            // Option 2 — individual env vars (most reliable, no JSON escaping issues)
            $envEmail = env('FIREBASE_CLIENT_EMAIL', '');
            $envKey   = env('FIREBASE_PRIVATE_KEY', '');
            if (! empty($envEmail) && ! empty($envKey)) {
                $clientEmail = $envEmail;
                // Render may store \n as literal \\n — convert back
                $privateKey  = str_replace('\\n', "\n", $envKey);
            }

            // Option 1 — JSON string
            if (! $clientEmail && ! empty($credJson)) {
                // Try direct parse first
                $creds = json_decode($credJson, true);
                // If that fails, try after stripslashes (Render double-escaping)
                if (! $creds) {
                    $creds = json_decode(stripslashes($credJson), true);
                }
                if ($creds) {
                    $clientEmail = $creds['client_email'] ?? '';
                    $privateKey  = $creds['private_key']  ?? '';
                    $tokenUri    = $creds['token_uri']     ?? $tokenUri;
                } else {
                    Log::warning('[FCM] FIREBASE_CREDENTIALS_JSON is not valid JSON: ' . json_last_error_msg());
                }
            }

            // Option 3 — file path
            if (! $clientEmail && ! empty($credPath) && file_exists($credPath)) {
                $creds = json_decode(file_get_contents($credPath), true);
                if ($creds) {
                    $clientEmail = $creds['client_email'] ?? '';
                    $privateKey  = $creds['private_key']  ?? '';
                    $tokenUri    = $creds['token_uri']     ?? $tokenUri;
                }
            }

            if (empty($clientEmail) || empty($privateKey)) {
                Log::warning('[FCM] No Firebase credentials found. Set FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY, or FIREBASE_CREDENTIALS_JSON, or FIREBASE_CREDENTIALS (file path).');
                return null;
            }

            // Normalize the private key — JSON-encoded keys have literal \n strings
            // instead of actual newline characters. Fix this before passing to openssl.
            $privateKey = str_replace('\n', "\n", $privateKey);
            // Also handle double-escaped \\n from some JSON encoders
            $privateKey = str_replace('\\n', "\n", $privateKey);
            // Ensure the PEM header/footer are on their own lines
            if (strpos($privateKey, "-----BEGIN PRIVATE KEY-----\n") === false) {
                $privateKey = str_replace('-----BEGIN PRIVATE KEY-----', "-----BEGIN PRIVATE KEY-----\n", $privateKey);
                $privateKey = str_replace('-----END PRIVATE KEY-----', "\n-----END PRIVATE KEY-----", $privateKey);
            }            $scope       = 'https://www.googleapis.com/auth/firebase.messaging';

            if (empty($clientEmail) || empty($privateKey)) {
                Log::warning('[FCM] Service account JSON is missing client_email or private_key.');
                return null;
            }

            // Build JWT: header.claims
            $now    = time();
            $header = $this->base64url(json_encode(['alg' => 'RS256', 'typ' => 'JWT']));
            $claims = $this->base64url(json_encode([
                'iss'   => $clientEmail,
                'scope' => $scope,
                'aud'   => $tokenUri,
                'iat'   => $now,
                'exp'   => $now + 3600,
            ]));

            $signingInput = "{$header}.{$claims}";
            $signature    = '';

            if (! openssl_sign($signingInput, $signature, $privateKey, OPENSSL_ALGO_SHA256)) {
                Log::warning('[FCM] Failed to sign JWT: ' . openssl_error_string());
                return null;
            }

            $jwt = "{$signingInput}." . $this->base64url($signature);

            // Exchange JWT for access token
            $response = Http::asForm()->post($tokenUri, [
                'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer',
                'assertion'  => $jwt,
            ]);

            if (! $response->successful()) {
                Log::warning('[FCM] Token exchange failed: ' . $response->body());
                return null;
            }

            return $response->json('access_token');
        });
    }

    private function base64url(string $data): string
    {
        return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    }

    // ── Public API ──────────────────────────────────────────────────────────

    /**
     * Send a push notification to a single device.
     *
     * @param  string  $token   FCM registration token
     * @param  string  $title   Notification title
     * @param  string  $body    Notification body
     * @param  array   $data    Optional key-value data payload (string values only)
     */
    public function sendToDevice(string $token, string $title, string $body, array $data = []): bool
    {
        if (empty($token)) {
            return false;
        }

        $accessToken = $this->getAccessToken();
        if (! $accessToken) {
            return false;
        }

        // FCM v1 requires all data values to be strings
        $stringData = array_map('strval', $data);

        try {
            $response = Http::withHeaders([
                'Authorization' => "Bearer {$accessToken}",
                'Content-Type'  => 'application/json',
            ])->post($this->fcmEndpoint, [
                'message' => [
                    'token'        => $token,
                    'notification' => [
                        'title' => $title,
                        'body'  => $body,
                    ],
                    'data'    => $stringData,
                    'android' => ['priority' => 'high'],
                    'apns'    => ['headers' => ['apns-priority' => '10']],
                    'webpush' => ['headers' => ['Urgency' => 'high']],
                ],
            ]);

            if ($response->successful()) {
                return true;
            }

            Log::warning('[FCM] Send failed (' . $response->status() . '): ' . $response->body());
            return false;
        } catch (\Exception $e) {
            Log::error('[FCM] Exception: ' . $e->getMessage());
            return false;
        }
    }

    /**
     * Send to multiple tokens — calls sendToDevice once per token.
     *
     * @param  string[]  $tokens
     */
    public function sendToMultiple(array $tokens, string $title, string $body, array $data = []): bool
    {
        if (empty($tokens)) return false;

        $allOk = true;
        foreach ($tokens as $token) {
            if (! $this->sendToDevice($token, $title, $body, $data)) {
                $allOk = false;
            }
        }
        return $allOk;
    }

    /**
     * Notify all admins (and optionally a specific user) of a new report.
     */
    public function notifyNewReport(\App\Models\Report $report): void
    {
        $tokens = \App\Models\User::whereIn('role', ['admin', 'staff', 'menro'])
            ->whereNotNull('fcm_token')
            ->pluck('fcm_token')
            ->toArray();

        if (! empty($tokens)) {
            $this->sendToMultiple(
                $tokens,
                'New Threat Report',
                "📍 {$report->title} — {$report->location_name}",
                ['type' => 'new_report', 'report_id' => (string) $report->id]
            );
        }
    }

    /**
     * Notify a user that their report status changed.
     */
    public function notifyReportStatus(\App\Models\Report $report): void
    {
        $token = $report->user?->fcm_token;
        if (! $token) return;

        $statusLabels = [
            'approved'      => 'Approved ✅',
            'rejected'      => 'Rejected ❌',
            'investigating' => 'Under Investigation 🔍',
            'resolved'      => 'Resolved ✅',
        ];

        $label = $statusLabels[$report->status] ?? ucfirst($report->status);

        $this->sendToDevice(
            $token,
            "Report {$label}",
            "Your report \"{$report->title}\" has been {$report->status}.",
            ['type' => 'report_status', 'report_id' => (string) $report->id, 'status' => $report->status]
        );
    }

    /**
     * Notify registered volunteers about a planting event.
     */
    public function notifyEventUpdate(\App\Models\PlantingEvent $event, string $message): void
    {
        // Notify all field_worker + volunteer
        $tokens = \App\Models\User::whereIn('role', ['field_worker', 'volunteer'])
            ->whereNotNull('fcm_token')
            ->pluck('fcm_token')
            ->toArray();

        if (! empty($tokens)) {
            $this->sendToMultiple(
                $tokens,
                "Event Update: {$event->name}",
                $message,
                ['type' => 'event_update', 'event_id' => (string) $event->id]
            );
        }
    }
}
