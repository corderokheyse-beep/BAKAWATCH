<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Http;

/**
 * Diagnostic endpoint — helps identify why FCM credentials are not working.
 * Only accessible to admin/menro/staff roles.
 */
class PushDebugController extends Controller
{
    public function check(Request $request): JsonResponse
    {
        $user       = $request->user();
        $credJson   = env('FIREBASE_CREDENTIALS_JSON', '');
        $credPath   = env('FIREBASE_CREDENTIALS', '');
        $clientEmail = env('FIREBASE_CLIENT_EMAIL', '');
        $privateKey  = env('FIREBASE_PRIVATE_KEY', '');

        $result = [
            'fcm_token_saved'              => ! empty($user->fcm_token),
            'fcm_token_length'             => strlen($user->fcm_token ?? ''),
            'FIREBASE_CLIENT_EMAIL_set'    => ! empty($clientEmail),
            'FIREBASE_PRIVATE_KEY_set'     => ! empty($privateKey),
            'FIREBASE_PRIVATE_KEY_length'  => strlen($privateKey),
            'FIREBASE_CREDENTIALS_JSON_set'=> ! empty($credJson),
            'FIREBASE_CREDENTIALS_JSON_len'=> strlen($credJson),
            'FIREBASE_CREDENTIALS_path'    => $credPath,
            'FIREBASE_CREDENTIALS_exists'  => ! empty($credPath) && file_exists($credPath),
        ];

        // Try parsing the JSON blob
        if (! empty($credJson)) {
            $parsed = json_decode($credJson, true);
            $result['json_parse_direct']       = $parsed !== null;
            $result['json_parse_stripslashes'] = json_decode(stripslashes($credJson), true) !== null;
            if ($parsed) {
                $result['json_has_client_email'] = isset($parsed['client_email']);
                $result['json_has_private_key']  = isset($parsed['private_key']);
                $result['json_client_email']     = $parsed['client_email'] ?? null;
            }
        }

        // Try individual vars
        if (! empty($clientEmail) && ! empty($privateKey)) {
            $fixedKey = str_replace('\\n', "\n", $privateKey);
            $result['private_key_starts_with'] = substr($fixedKey, 0, 27);
            $result['private_key_ends_with']   = substr($fixedKey, -26);

            // Try to sign something to verify the key is valid
            $testSign = '';
            $signOk   = openssl_sign('test', $testSign, $fixedKey, OPENSSL_ALGO_SHA256);
            $result['private_key_sign_test'] = $signOk ? 'OK' : openssl_error_string();
        }

        // Try OAuth2 token exchange if credentials look valid
        $canAttemptOAuth = (! empty($clientEmail) && ! empty($privateKey))
            || (! empty($credJson) && json_decode($credJson, true) !== null)
            || (! empty($credPath) && file_exists($credPath));

        if ($canAttemptOAuth) {
            // Attempt to get a token (cached version may be stale — bypass cache)
            try {
                $email = $clientEmail;
                $key   = ! empty($privateKey) ? str_replace('\\n', "\n", $privateKey) : null;
                if (! $email && ! empty($credJson)) {
                    $c     = json_decode($credJson, true) ?? json_decode(stripslashes($credJson), true);
                    $email = $c['client_email'] ?? '';
                    $key   = $c['private_key']  ?? '';
                }
                $tokenUri = 'https://oauth2.googleapis.com/token';
                $scope    = 'https://www.googleapis.com/auth/firebase.messaging';
                $now      = time();

                $b64 = fn($d) => rtrim(strtr(base64_encode($d), '+/', '-_'), '=');
                $header = $b64(json_encode(['alg' => 'RS256', 'typ' => 'JWT']));
                $claims = $b64(json_encode([
                    'iss' => $email, 'scope' => $scope, 'aud' => $tokenUri,
                    'iat' => $now,   'exp' => $now + 3600,
                ]));
                $sig = '';
                $ok  = openssl_sign("{$header}.{$claims}", $sig, $key, OPENSSL_ALGO_SHA256);
                if (! $ok) {
                    $result['oauth_attempt'] = 'JWT sign failed: ' . openssl_error_string();
                } else {
                    $jwt = "{$header}.{$claims}." . $b64($sig);
                    $resp = Http::timeout(10)->asForm()->post($tokenUri, [
                        'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer',
                        'assertion'  => $jwt,
                    ]);
                    $result['oauth_http_status'] = $resp->status();
                    $result['oauth_attempt']     = $resp->successful() ? 'SUCCESS — got access token' : $resp->body();
                }
            } catch (\Exception $e) {
                $result['oauth_attempt'] = 'Exception: ' . $e->getMessage();
            }
        }

        // Try sending a real FCM message if OAuth succeeded
        if (isset($result['oauth_http_status']) && $result['oauth_http_status'] === 200) {
            $accessToken = trim(explode(' — ', $result['oauth_attempt'])[0] === 'SUCCESS' ? '' : '');
            // Re-run a live FCM send test using the token we just got
            try {
                $jwt2 = '';
                $b64 = fn($d) => rtrim(strtr(base64_encode($d), '+/', '-_'), '=');
                $now2 = time();
                $h2 = $b64(json_encode(['alg'=>'RS256','typ'=>'JWT']));
                $c2 = $b64(json_encode(['iss'=>$email,'scope'=>'https://www.googleapis.com/auth/firebase.messaging','aud'=>$tokenUri,'iat'=>$now2,'exp'=>$now2+3600]));
                $s2 = '';
                openssl_sign("{$h2}.{$c2}", $s2, $key, OPENSSL_ALGO_SHA256);
                $jwt2 = "{$h2}.{$c2}.".$b64($s2);
                $tr = \Illuminate\Support\Facades\Http::timeout(10)->asForm()->post($tokenUri, ['grant_type'=>'urn:ietf:params:oauth:grant-type:jwt-bearer','assertion'=>$jwt2]);
                $at = $tr->json('access_token');
                if ($at) {
                    $fcmUrl = "https://fcm.googleapis.com/v1/projects/bakawatch-9b315/messages:send";
                    $fcmToken = $request->user()->fcm_token;
                    $fr = \Illuminate\Support\Facades\Http::withHeaders(['Authorization'=>"Bearer {$at}",'Content-Type'=>'application/json'])->post($fcmUrl, ['message'=>['token'=>$fcmToken,'notification'=>['title'=>'Debug Test','body'=>'FCM debug test'],'data'=>['type'=>'debug']]]);
                    $result['fcm_send_status'] = $fr->status();
                    $result['fcm_send_body'] = $fr->body();
                }
            } catch (\Exception $e) {
                $result['fcm_send_error'] = $e->getMessage();
            }
        }

        return response()->json($result);
    }
}
