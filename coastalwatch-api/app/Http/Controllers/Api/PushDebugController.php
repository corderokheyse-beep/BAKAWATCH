<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\FcmService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;

/**
 * Diagnostic endpoint — helps identify why FCM credentials are not working.
 * Only accessible to admin/menro/staff roles.
 */
class PushDebugController extends Controller
{
    public function check(Request $request, FcmService $fcm): JsonResponse
    {
        $user        = $request->user();
        $credJson    = trim((string) (config('services.firebase.credentials_json') ?: env('FIREBASE_CREDENTIALS_JSON', '')));
        $credPath    = trim((string) (config('services.firebase.credentials') ?: env('FIREBASE_CREDENTIALS', '')));
        $clientEmail = trim((string) (config('services.firebase.client_email') ?: env('FIREBASE_CLIENT_EMAIL', '')));
        $privateKey  = (string) (config('services.firebase.private_key') ?: env('FIREBASE_PRIVATE_KEY', ''));

        $result = [
            'config_cached'                 => app()->configurationIsCached(),
            'fcm_token_saved'               => ! empty($user->fcm_token),
            'fcm_token_length'              => strlen($user->fcm_token ?? ''),
            'FIREBASE_CLIENT_EMAIL_set'     => $clientEmail !== '',
            'FIREBASE_CLIENT_EMAIL_valid'   => $clientEmail !== '' && filter_var($clientEmail, FILTER_VALIDATE_EMAIL) !== false,
            'FIREBASE_PRIVATE_KEY_set'      => trim($privateKey) !== '',
            'FIREBASE_PRIVATE_KEY_length'   => strlen($privateKey),
            'FIREBASE_CREDENTIALS_JSON_set' => $credJson !== '',
            'FIREBASE_CREDENTIALS_JSON_len' => strlen($credJson),
            'FIREBASE_CREDENTIALS_path'     => $credPath,
            'FIREBASE_CREDENTIALS_exists'   => $credPath !== '' && is_file($credPath),
        ];

        if ($credJson !== '') {
            $parsed = $fcm->decodeCredentialsJson($credJson);
            $result['json_parsed'] = $parsed !== null;
            if ($parsed !== null) {
                $result['json_has_client_email'] = ! empty($parsed['client_email']);
                $result['json_has_private_key']  = ! empty($parsed['private_key']);
                $result['json_client_email']     = $parsed['client_email'] ?? null;
                $result['json_project_id']       = $parsed['project_id'] ?? null;
            }
        }

        $creds = $fcm->resolveCredentials();
        $result['resolved_credentials'] = $creds !== null;
        if ($creds === null) {
            $result['resolve_error'] = $fcm->getLastError();

            return response()->json($result);
        }

        $result['resolved_project_id']   = $creds['project_id'];
        $result['resolved_client_email'] = $creds['client_email'];

        try {
            $b64    = static fn (string $d): string => rtrim(strtr(base64_encode($d), '+/', '-_'), '=');
            $now    = time();
            $header = $b64(json_encode(['alg' => 'RS256', 'typ' => 'JWT']));
            $claims = $b64(json_encode([
                'iss'   => $creds['client_email'],
                'scope' => 'https://www.googleapis.com/auth/firebase.messaging',
                'aud'   => $creds['token_uri'],
                'iat'   => $now,
                'exp'   => $now + 3600,
            ]));

            $sig = '';
            $ok  = @openssl_sign("{$header}.{$claims}", $sig, $creds['private_key'], OPENSSL_ALGO_SHA256);
            if (! $ok) {
                $result['oauth_attempt'] = 'JWT sign failed: ' . (openssl_error_string() ?: 'unknown OpenSSL error');

                return response()->json($result);
            }

            $jwt  = "{$header}.{$claims}." . $b64($sig);
            $resp = Http::timeout(10)->asForm()->post($creds['token_uri'], [
                'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer',
                'assertion'  => $jwt,
            ]);

            $result['oauth_http_status'] = $resp->status();
            $result['oauth_attempt']     = $resp->successful() ? 'SUCCESS — got access token' : $resp->body();

            $at = (string) $resp->json('access_token', '');
            if ($resp->successful() && $at !== '' && ! empty($user->fcm_token)) {
                $fcmUrl = "https://fcm.googleapis.com/v1/projects/{$creds['project_id']}/messages:send";
                $fr     = Http::timeout(10)->withHeaders([
                    'Authorization' => "Bearer {$at}",
                    'Content-Type'  => 'application/json',
                ])->post($fcmUrl, [
                    'message' => [
                        'token'        => $user->fcm_token,
                        'notification' => ['title' => 'Debug Test', 'body' => 'FCM debug test'],
                        'data'         => ['type' => 'debug'],
                    ],
                ]);
                $result['fcm_send_status'] = $fr->status();
                $result['fcm_send_body']   = $fr->body();
            }
        } catch (\Throwable $e) {
            $result['oauth_attempt'] = 'Exception: ' . $e->getMessage();
        }

        // ML service config check
        $result['ml_service_url_config'] = config('services.ml.url');
        $result['ml_service_url_env']    = env('ML_SERVICE_URL', 'NOT_SET');

        return response()->json($result);
    }
}
