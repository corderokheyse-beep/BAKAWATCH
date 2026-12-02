<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Firebase Cloud Messaging (FCM) v1 HTTP API service.
 *
 * Supports three credential sources via config/services.php (compatible with
 * `php artisan config:cache`):
 *   1. FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY
 *   2. FIREBASE_CREDENTIALS_JSON (raw or escaped service-account JSON)
 *   3. FIREBASE_CREDENTIALS (path to service-account JSON file)
 */
class FcmService
{
    private const DEFAULT_PROJECT_ID = 'bakawatch-9b315';
    private const DEFAULT_TOKEN_URI  = 'https://oauth2.googleapis.com/token';
    private const FCM_SCOPE          = 'https://www.googleapis.com/auth/firebase.messaging';

    private ?string $lastError = null;
    private ?string $lastErrorCode = null;

    public function getLastError(): ?string
    {
        return $this->lastError;
    }

    public function getLastErrorCode(): ?string
    {
        return $this->lastErrorCode;
    }

    // ── Credentials & OAuth2 ────────────────────────────────────────────────

    /**
     * Resolve and validate Firebase service account credentials from config.
     *
     * @return array{client_email:string, private_key:string, token_uri:string, project_id:string}|null
     */
    public function resolveCredentials(): ?array
    {
        $configProjectId = trim((string) (config('services.firebase.project_id') ?: env('FIREBASE_PROJECT_ID', '')));
        $envEmail        = trim((string) (config('services.firebase.client_email') ?: env('FIREBASE_CLIENT_EMAIL', '')));
        $envKey          = (string) (config('services.firebase.private_key') ?: env('FIREBASE_PRIVATE_KEY', ''));
        $credJson        = trim((string) (config('services.firebase.credentials_json') ?: env('FIREBASE_CREDENTIALS_JSON', '')));
        $credPath        = trim((string) (config('services.firebase.credentials') ?: env('FIREBASE_CREDENTIALS', '')));

        $notes = [];

        // Option 1: Individual env vars (only accept if email is a real email and key is a valid PEM).
        if ($envEmail !== '' || $envKey !== '') {
            $emailValid = filter_var($envEmail, FILTER_VALIDATE_EMAIL) !== false;
            if (! $emailValid) {
                $notes[] = 'FIREBASE_CLIENT_EMAIL is not a valid email address';
                Log::warning('[FCM] Ignoring FIREBASE_CLIENT_EMAIL because it is not a valid email address.');
            } elseif (trim($envKey) === '') {
                $notes[] = 'FIREBASE_PRIVATE_KEY is empty';
                Log::warning('[FCM] Ignoring FIREBASE_CLIENT_EMAIL because FIREBASE_PRIVATE_KEY is empty.');
            } else {
                $normalizedKey = $this->normalizePrivateKey($envKey);
                if ($this->isValidPrivateKey($normalizedKey)) {
                    return [
                        'client_email' => $envEmail,
                        'private_key'  => $normalizedKey,
                        'token_uri'    => self::DEFAULT_TOKEN_URI,
                        'project_id'   => $configProjectId !== '' ? $configProjectId : self::DEFAULT_PROJECT_ID,
                    ];
                }
                $notes[] = 'FIREBASE_PRIVATE_KEY is not a valid PEM private key';
                Log::warning('[FCM] Ignoring FIREBASE_CLIENT_EMAIL/FIREBASE_PRIVATE_KEY because private key could not be parsed by OpenSSL.');
            }
        }

        // Option 2: FIREBASE_CREDENTIALS_JSON string.
        if ($credJson !== '') {
            $creds = $this->decodeCredentialsJson($credJson);
            if ($creds !== null) {
                $email      = trim((string) ($creds['client_email'] ?? ''));
                $privateKey = $this->normalizePrivateKey((string) ($creds['private_key'] ?? ''));
                $tokenUri   = trim((string) ($creds['token_uri'] ?? self::DEFAULT_TOKEN_URI)) ?: self::DEFAULT_TOKEN_URI;
                $projectId  = trim((string) ($creds['project_id'] ?? '')) ?: ($configProjectId !== '' ? $configProjectId : self::DEFAULT_PROJECT_ID);

                if (filter_var($email, FILTER_VALIDATE_EMAIL) !== false && $this->isValidPrivateKey($privateKey)) {
                    return [
                        'client_email' => $email,
                        'private_key'  => $privateKey,
                        'token_uri'    => $tokenUri,
                        'project_id'   => $projectId,
                    ];
                }
                $notes[] = 'FIREBASE_CREDENTIALS_JSON is missing a valid client_email or private_key';
                Log::warning('[FCM] FIREBASE_CREDENTIALS_JSON decoded, but client_email or private_key is invalid.');
            } else {
                $notes[] = 'FIREBASE_CREDENTIALS_JSON is not valid JSON (' . json_last_error_msg() . ')';
                Log::warning('[FCM] FIREBASE_CREDENTIALS_JSON is not valid JSON: ' . json_last_error_msg());
            }
        }

        // Option 3: FIREBASE_CREDENTIALS file path (local dev).
        if ($credPath !== '' && is_file($credPath)) {
            $creds = json_decode((string) file_get_contents($credPath), true);
            if (is_array($creds)) {
                $email      = trim((string) ($creds['client_email'] ?? ''));
                $privateKey = $this->normalizePrivateKey((string) ($creds['private_key'] ?? ''));
                $tokenUri   = trim((string) ($creds['token_uri'] ?? self::DEFAULT_TOKEN_URI)) ?: self::DEFAULT_TOKEN_URI;
                $projectId  = trim((string) ($creds['project_id'] ?? '')) ?: ($configProjectId !== '' ? $configProjectId : self::DEFAULT_PROJECT_ID);

                if (filter_var($email, FILTER_VALIDATE_EMAIL) !== false && $this->isValidPrivateKey($privateKey)) {
                    return [
                        'client_email' => $email,
                        'private_key'  => $privateKey,
                        'token_uri'    => $tokenUri,
                        'project_id'   => $projectId,
                    ];
                }
            }
            $notes[] = 'FIREBASE_CREDENTIALS file is invalid or missing client_email/private_key';
        }

        $detail = ! empty($notes) ? ' (' . implode('; ', $notes) . ')' : '';
        $this->lastError = 'No valid Firebase credentials configured on server' . $detail . '.';
        $this->lastErrorCode = 'MISSING_CREDENTIALS';
        Log::warning('[FCM] ' . $this->lastError);

        return null;
    }

    /**
     * Decode a service-account JSON string, handling Render double-escaping,
     * surrounding quotes, and raw newlines inside JSON string literals.
     */
    public function decodeCredentialsJson(string $raw): ?array
    {
        $candidates = [$raw];

        // Strip matching outer single or double quotes if pasted with quotes.
        if (strlen($raw) >= 2) {
            $first = $raw[0];
            $last  = $raw[strlen($raw) - 1];
            if (($first === '"' && $last === '"') || ($first === "'" && $last === "'")) {
                $candidates[] = substr($raw, 1, -1);
            }
        }

        foreach ($candidates as $candidate) {
            $decoded = json_decode($candidate, true);
            if (is_array($decoded)) {
                return $decoded;
            }

            $stripped = stripslashes($candidate);
            $decoded  = json_decode($stripped, true);
            if (is_array($decoded)) {
                return $decoded;
            }

            // Escape literal newlines inside JSON string values (common when pasting into env forms).
            $escapedNewlines = preg_replace_callback(
                '/"(?:\\\\.|[^"\\\\])*"/s',
                static fn (array $m): string => str_replace(["\r\n", "\r", "\n"], '\\n', $m[0]),
                $candidate
            );
            if (is_string($escapedNewlines)) {
                $decoded = json_decode($escapedNewlines, true);
                if (is_array($decoded)) {
                    return $decoded;
                }
            }
        }

        return null;
    }

    /**
     * Normalize a PEM private key from JSON or env vars into canonical OpenSSL PEM format.
     */
    public function normalizePrivateKey(string $key): string
    {
        $key = trim($key);
        if (strlen($key) >= 2 && (($key[0] === '"' && $key[strlen($key) - 1] === '"') || ($key[0] === "'" && $key[strlen($key) - 1] === "'"))) {
            $key = substr($key, 1, -1);
        }

        // Convert double-escaped \\n, single-escaped \n, and CRLF into real LF.
        $key = str_replace(['\\r\\n', '\\n', '\\r', "\r\n", "\r"], "\n", $key);

        if (preg_match('/-----BEGIN ([A-Z ]+)-----(.*?)-----END \1-----/s', $key, $matches)) {
            $type = $matches[1];
            $body = preg_replace('/\s+/', '', $matches[2]) ?? '';

            return "-----BEGIN {$type}-----\n" . chunk_split($body, 64, "\n") . "-----END {$type}-----\n";
        }

        return $key;
    }

    private function isValidPrivateKey(string $privateKey): bool
    {
        if ($privateKey === '') {
            return false;
        }
        $pkey = @openssl_pkey_get_private($privateKey);
        if ($pkey === false) {
            while (openssl_error_string() !== false) {
                // drain OpenSSL error queue
            }

            return false;
        }

        return true;
    }

    /**
     * Obtain a valid OAuth2 access token, cached for 50 minutes (only on success).
     */
    private function getAccessToken(array $creds, bool $forceRefresh = false): ?string
    {
        $cacheKey = 'fcm_oauth_token_v6_' . substr(sha1($creds['client_email'] . '|' . $creds['project_id']), 0, 12);

        if (! $forceRefresh) {
            $cached = Cache::get($cacheKey);
            if (is_string($cached) && $cached !== '') {
                return $cached;
            }
        } else {
            Cache::forget($cacheKey);
        }

        $now    = time();
        $header = $this->base64url(json_encode(['alg' => 'RS256', 'typ' => 'JWT']));
        $claims = $this->base64url(json_encode([
            'iss'   => $creds['client_email'],
            'scope' => self::FCM_SCOPE,
            'aud'   => $creds['token_uri'],
            'iat'   => $now,
            'exp'   => $now + 3600,
        ]));

        $signingInput = "{$header}.{$claims}";
        $signature    = '';

        if (! @openssl_sign($signingInput, $signature, $creds['private_key'], OPENSSL_ALGO_SHA256)) {
            $err = openssl_error_string() ?: 'unknown OpenSSL error';
            $this->lastError = 'Failed to sign Firebase JWT: ' . $err;
            $this->lastErrorCode = 'JWT_SIGN_FAILED';
            Log::warning('[FCM] ' . $this->lastError);

            return null;
        }

        $jwt = "{$signingInput}." . $this->base64url($signature);

        try {
            $response = Http::timeout(8)->asForm()->post($creds['token_uri'], [
                'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer',
                'assertion'  => $jwt,
            ]);
        } catch (\Throwable $e) {
            $this->lastError = 'OAuth2 token request failed: ' . $e->getMessage();
            $this->lastErrorCode = 'OAUTH_NETWORK_ERROR';
            Log::warning('[FCM] ' . $this->lastError);

            return null;
        }

        if (! $response->successful()) {
            $oauthError = $response->json('error');
            $oauthDesc  = $response->json('error_description');
            $summary    = $oauthError
                ? ($oauthError . ($oauthDesc ? ": {$oauthDesc}" : ''))
                : $response->body();

            $this->lastError = "Google OAuth2 token exchange failed (HTTP {$response->status()}): {$summary}";
            $this->lastErrorCode = 'OAUTH_EXCHANGE_FAILED';
            Log::warning('[FCM] ' . $this->lastError);

            return null;
        }

        $accessToken = (string) $response->json('access_token', '');
        if ($accessToken === '') {
            $this->lastError = 'Google OAuth2 response did not contain an access_token.';
            $this->lastErrorCode = 'OAUTH_EMPTY_TOKEN';
            Log::warning('[FCM] ' . $this->lastError);

            return null;
        }

        Cache::put($cacheKey, $accessToken, 3000);

        return $accessToken;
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
        $this->lastError     = null;
        $this->lastErrorCode = null;

        if ($token === '') {
            $this->lastError     = 'Empty FCM registration token.';
            $this->lastErrorCode = 'EMPTY_TOKEN';

            return false;
        }

        $creds = $this->resolveCredentials();
        if ($creds === null) {
            return false;
        }

        $accessToken = $this->getAccessToken($creds);
        if (! $accessToken) {
            return false;
        }

        $endpoint    = "https://fcm.googleapis.com/v1/projects/{$creds['project_id']}/messages:send";
        $stringData  = array_map('strval', $data);
        $resolvedUrl = $this->resolveNotificationUrl($stringData);
        $stringData['url'] = $resolvedUrl;
        $payload     = [
            'message' => [
                'token'        => $token,
                'notification' => [
                    'title' => $title,
                    'body'  => $body,
                ],
                'data'    => $stringData,
                'android' => [
                    'priority' => 'high',
                    'notification' => [
                        'channel_id'    => 'bakawatch_alerts',
                        'default_sound' => true,
                        'visibility'    => 'PUBLIC',
                    ],
                ],
                'apns'    => [
                    'headers' => ['apns-priority' => '10'],
                    'payload' => ['aps' => ['sound' => 'default', 'badge' => 1]],
                ],
                'webpush' => [
                    'headers' => ['Urgency' => 'high', 'TTL' => '86400'],
                    'fcm_options' => [
                        'link' => $resolvedUrl,
                    ],
                    'notification' => [
                        'title'              => $title,
                        'body'               => $body,
                        'icon'               => '/images/bakawatch-logo.png',
                        'badge'              => '/images/pwa-192.png',
                        'requireInteraction' => false,
                        'silent'             => false,
                        'vibrate'            => [300, 100, 300],
                        'data'               => $stringData,
                    ],
                ],
            ],
        ];

        try {
            $response = Http::timeout(5)->withHeaders([
                'Authorization' => "Bearer {$accessToken}",
                'Content-Type'  => 'application/json',
            ])->post($endpoint, $payload);

            // Retry once with a fresh OAuth2 token only when Google rejects our OAuth token
            // (do not retry on THIRD_PARTY_AUTH_ERROR, which is a VAPID/browser push key mismatch).
            $errCodeFirst = $response->json('error.details.0.errorCode');
            if ($response->status() === 401 && $response->json('error.status') === 'UNAUTHENTICATED' && $errCodeFirst !== 'THIRD_PARTY_AUTH_ERROR') {
                $freshToken = $this->getAccessToken($creds, true);
                if ($freshToken) {
                    $response = Http::timeout(5)->withHeaders([
                        'Authorization' => "Bearer {$freshToken}",
                        'Content-Type'  => 'application/json',
                    ])->post($endpoint, $payload);
                }
            }

            if ($response->successful()) {
                return true;
            }

            $errCode = (string) ($response->json('error.details.0.errorCode')
                ?? $response->json('error.status')
                ?? 'FCM_HTTP_' . $response->status());
            $errMsg  = (string) ($response->json('error.message') ?? $response->body());

            $this->lastErrorCode = $errCode;
            if ($errCode === 'THIRD_PARTY_AUTH_ERROR') {
                $this->lastError = 'FCM API error (HTTP 401 THIRD_PARTY_AUTH_ERROR): Browser push service rejected VAPID auth. Verify NEXT_PUBLIC_FIREBASE_VAPID_KEY in Vercel matches Firebase Console -> Cloud Messaging -> Web Push certificates, then clear site data and reload.';
            } else {
                $this->lastError = "FCM API error (HTTP {$response->status()} {$errCode}): {$errMsg}";
            }
            if (in_array($errCode, ['UNREGISTERED', 'INVALID_ARGUMENT'], true) || $response->status() === 404) {
                try {
                    \App\Models\User::where('fcm_token', $token)->update(['fcm_token' => null]);
                } catch (\Throwable) {}
            }
            Log::warning('[FCM] Send failed (' . $response->status() . '): ' . $response->body());

            return false;
        } catch (\Throwable $e) {
            $this->lastErrorCode = 'FCM_EXCEPTION';
            $this->lastError     = 'FCM request exception: ' . $e->getMessage();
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
        if (empty($tokens)) {
            return false;
        }

        $allOk = true;
        foreach ($tokens as $token) {
            if (! $this->sendToDevice($token, $title, $body, $data)) {
                $allOk = false;
            }
        }

        return $allOk;
    }

    /**
     * Send a push notification to all active users matching the given roles.
     *
     * @param  string[]  $roles
     */
    public function notifyRoles(
        array $roles,
        string $title,
        string $body,
        array $data = [],
        ?int $excludeUserId = null
    ): void {
        $tokens = \App\Models\User::whereIn('role', $roles)
            ->where('is_active', true)
            ->when($excludeUserId !== null, fn ($q) => $q->where('id', '!=', $excludeUserId))
            ->whereNotNull('fcm_token')
            ->pluck('fcm_token')
            ->unique()
            ->values()
            ->toArray();

        if (! empty($tokens)) {
            $this->sendToMultiple($tokens, $title, $body, $data);
        }
    }

    /**
     * Send a push notification to a single user by ID (if active and registered).
     */
    public function notifyUserId(?int $userId, string $title, string $body, array $data = []): void
    {
        if (! $userId) {
            return;
        }

        $token = \App\Models\User::where('id', $userId)
            ->where('is_active', true)
            ->whereNotNull('fcm_token')
            ->value('fcm_token');

        if ($token) {
            $this->sendToDevice($token, $title, $body, $data);
        }
    }

    /**
     * Notify all admins (and optionally a specific user) of a new report.
     */
    public function notifyNewReport(\App\Models\Report $report): void
    {
        $location = trim((string) ($report->location_name ?? ''));
        $body = $location !== ''
            ? "{$report->title} — {$location}"
            : $report->title;

        $this->notifyRoles(
            ['admin', 'staff', 'menro'],
            'New Threat Report',
            $body,
            ['type' => 'new_report', 'report_id' => (string) $report->id]
        );
    }

    /**
     * Notify a user that their report status changed.
     */
    public function notifyReportStatus(\App\Models\Report $report): void
    {
        $token = $report->user?->fcm_token;
        if (! $token) {
            return;
        }

        $statusLabels = [
            'pending'       => 'Pending Review ⏳',
            'under_review'  => 'Under Review 🔍',
            'approved'      => 'Approved ✅',
            'rejected'      => 'Rejected ❌',
            'investigating' => 'Under Investigation 🔍',
            'resolved'      => 'Resolved ✅',
        ];

        $label = $statusLabels[$report->status] ?? ucfirst(str_replace('_', ' ', $report->status));

        $this->sendToDevice(
            $token,
            "Report {$label}",
            "Your report \"{$report->title}\" is now {$report->status}.",
            ['type' => 'report_status', 'report_id' => (string) $report->id, 'status' => $report->status]
        );
    }

    /**
     * Notify registered volunteers about a planting event.
     */
    public function notifyEventUpdate(\App\Models\PlantingEvent $event, string $message): void
    {
        // Notify all active field_worker + volunteer
        $tokens = \App\Models\User::whereIn('role', ['field_worker', 'volunteer'])
            ->where('is_active', true)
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

    /**
     * Resolve an accurate deep-link route for push notification clicks.
     */
    private function resolveNotificationUrl(array $data): string
    {
        if (! empty($data['url'])) {
            return $data['url'];
        }

        $type = $data['type'] ?? '';
        return match (true) {
            in_array($type, ['new_report', 'report_status'], true) && ! empty($data['report_id'])
                => '/reports/' . $data['report_id'],
            $type === 'plantation_flagged' && ! empty($data['record_id'])
                => '/plantation/' . $data['record_id'],
            str_starts_with($type, 'event_request_')
                => '/events?tab=requests',
            in_array($type, ['new_event', 'event_update', 'event_cancelled', 'event_deleted', 'event_registration'], true)
                => '/events',
            default => '/dashboard',
        };
    }
}
