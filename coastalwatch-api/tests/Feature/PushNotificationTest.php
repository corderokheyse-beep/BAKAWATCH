<?php

use App\Models\User;
use App\Services\FcmService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

beforeEach(function () {
    Cache::flush();
    config([
        'services.firebase.project_id'       => 'bakawatch-9b315',
        'services.firebase.credentials'      => '',
        'services.firebase.credentials_json' => '',
        'services.firebase.client_email'     => '',
        'services.firebase.private_key'      => '',
    ]);
});

function generateTestServiceAccount(string $email = 'firebase-adminsdk@bakawatch-9b315.iam.gserviceaccount.com'): array
{
    $options = [
        'private_key_bits' => 2048,
        'private_key_type' => OPENSSL_KEYTYPE_RSA,
    ];

    $tempCfg = null;
    $res = @openssl_pkey_new($options);
    if ($res === false) {
        // Windows PHP CLI often lacks a default OPENSSL_CONF path for key generation.
        $tempCfg = tempnam(sys_get_temp_dir(), 'ossl');
        file_put_contents($tempCfg, "[req]\ndistinguished_name=dn\n[dn]\n");
        $options['config'] = $tempCfg;
        $res = openssl_pkey_new($options);
    }

    expect($res)->not->toBeFalse('OpenSSL failed to generate RSA keypair: ' . (openssl_error_string() ?: ''));

    $privateKey = '';
    openssl_pkey_export($res, $privateKey, null, $options);
    if ($tempCfg !== null && is_file($tempCfg)) {
        @unlink($tempCfg);
    }

    return [
        'type'         => 'service_account',
        'project_id'   => 'bakawatch-9b315',
        'client_email' => $email,
        'private_key'  => $privateKey,
        'token_uri'    => 'https://oauth2.googleapis.com/token',
    ];
}

function makeInMemoryUser(string $role, ?string $fcmToken): User
{
    $user = new class extends User {
        public function update(array $attributes = [], array $options = []): bool
        {
            $this->forceFill($attributes);

            return true;
        }
    };

    return $user->forceFill([
        'id'        => 1,
        'name'      => 'Test User',
        'email'     => 'test@bakawatch.local',
        'role'      => $role,
        'fcm_token' => $fcmToken,
    ]);
}

test('push test succeeds using FIREBASE_CREDENTIALS_JSON from config even when FIREBASE_CLIENT_EMAIL holds a private key', function () {
    $sa = generateTestServiceAccount();

    // Reproduces the Render config state where FIREBASE_CLIENT_EMAIL holds the
    // PEM private key while FIREBASE_CREDENTIALS_JSON has valid JSON.
    config([
        'services.firebase.client_email'     => $sa['private_key'],
        'services.firebase.private_key'      => '',
        'services.firebase.credentials_json' => json_encode($sa),
    ]);

    Http::fake([
        'oauth2.googleapis.com/token' => Http::response(['access_token' => 'test-oauth-token', 'expires_in' => 3600], 200),
        'fcm.googleapis.com/v1/projects/bakawatch-9b315/messages:send' => Http::response(['name' => 'projects/bakawatch-9b315/messages/123'], 200),
    ]);

    $menro = makeInMemoryUser('menro', 'fake-device-fcm-token');

    $this->actingAs($menro)
        ->postJson('/api/push/test')
        ->assertOk()
        ->assertJsonPath('message', 'Test push sent successfully.');

    Http::assertSentCount(2);
});

test('push test handles double-escaped FIREBASE_CREDENTIALS_JSON and single-line private keys', function () {
    $sa = generateTestServiceAccount();
    $sa['private_key'] = str_replace("\n", '\\n', trim($sa['private_key']));

    config([
        'services.firebase.credentials_json' => addslashes(json_encode($sa)),
    ]);

    Http::fake([
        'oauth2.googleapis.com/token' => Http::response(['access_token' => 'test-oauth-token'], 200),
        'fcm.googleapis.com/v1/projects/bakawatch-9b315/messages:send' => Http::response(['name' => 'projects/bakawatch-9b315/messages/456'], 200),
    ]);

    $menro = makeInMemoryUser('menro', 'fake-device-fcm-token');

    $this->actingAs($menro)
        ->postJson('/api/push/test')
        ->assertOk();
});

test('push test normalizes space-separated PEM private key in FIREBASE_PRIVATE_KEY', function () {
    $sa = generateTestServiceAccount();
    $flattenedKey = preg_replace('/\s+/', ' ', trim($sa['private_key']));

    config([
        'services.firebase.client_email' => $sa['client_email'],
        'services.firebase.private_key'  => $flattenedKey,
    ]);

    Http::fake([
        'oauth2.googleapis.com/token' => Http::response(['access_token' => 'test-oauth-token'], 200),
        'fcm.googleapis.com/v1/projects/bakawatch-9b315/messages:send' => Http::response(['name' => 'ok'], 200),
    ]);

    $fcm = app(FcmService::class);
    expect($fcm->sendToDevice('device-token', 'Title', 'Body'))->toBeTrue();
});

test('push test clears UNREGISTERED fcm token and returns 422 with clear guidance', function () {
    $sa = generateTestServiceAccount();
    config([
        'services.firebase.client_email' => $sa['client_email'],
        'services.firebase.private_key'  => $sa['private_key'],
    ]);

    Http::fake([
        'oauth2.googleapis.com/token' => Http::response(['access_token' => 'test-oauth-token'], 200),
        'fcm.googleapis.com/v1/projects/bakawatch-9b315/messages:send' => Http::response([
            'error' => [
                'code'    => 404,
                'message' => 'Requested entity was not found.',
                'status'  => 'NOT_FOUND',
                'details' => [
                    ['@type' => 'type.googleapis.com/google.firebase.fcm.v1.FcmError', 'errorCode' => 'UNREGISTERED'],
                ],
            ],
        ], 404),
    ]);

    $menro = makeInMemoryUser('menro', 'stale-device-token');

    $this->actingAs($menro)
        ->postJson('/api/push/test')
        ->assertStatus(422)
        ->assertJsonPath('error_code', 'UNREGISTERED');

    expect($menro->fcm_token)->toBeNull();
});

test('push test returns detailed OAuth2 error instead of generic message when Google rejects JWT and does not cache failure', function () {
    $sa = generateTestServiceAccount();
    config([
        'services.firebase.credentials_json' => json_encode($sa),
    ]);

    Http::fake([
        'oauth2.googleapis.com/token' => Http::sequence()
            ->push([
                'error'             => 'invalid_grant',
                'error_description' => 'Invalid JWT Signature.',
            ], 400)
            ->push(['access_token' => 'recovered-token'], 200),
        'fcm.googleapis.com/v1/projects/bakawatch-9b315/messages:send' => Http::response(['name' => 'ok'], 200),
    ]);

    $menro = makeInMemoryUser('menro', 'fake-device-fcm-token');

    $this->actingAs($menro)
        ->postJson('/api/push/test')
        ->assertStatus(500)
        ->assertJsonPath('error_code', 'OAUTH_EXCHANGE_FAILED')
        ->assertJsonPath('message', 'Google OAuth2 token exchange failed (HTTP 400): invalid_grant: Invalid JWT Signature.');

    // Second attempt should NOT be poisoned by cached null/failure.
    $this->actingAs($menro)
        ->postJson('/api/push/test')
        ->assertOk();
});

test('push debug endpoint reports config status and tests FCM send', function () {
    $sa = generateTestServiceAccount();
    config([
        'services.firebase.credentials_json' => json_encode($sa),
    ]);

    Http::fake([
        'oauth2.googleapis.com/token' => Http::response(['access_token' => 'debug-token'], 200),
        'fcm.googleapis.com/v1/projects/bakawatch-9b315/messages:send' => Http::response(['name' => 'ok'], 200),
    ]);

    $admin = makeInMemoryUser('admin', 'debug-fcm-token');

    $this->actingAs($admin)
        ->getJson('/api/push/debug')
        ->assertOk()
        ->assertJsonPath('resolved_credentials', true)
        ->assertJsonPath('resolved_client_email', $sa['client_email'])
        ->assertJsonPath('oauth_http_status', 200)
        ->assertJsonPath('fcm_send_status', 200);
});

test('push test does not retry OAuth on THIRD_PARTY_AUTH_ERROR and explains VAPID mismatch', function () {
    $sa = generateTestServiceAccount();
    config([
        'services.firebase.credentials_json' => json_encode($sa),
    ]);

    Http::fake([
        'oauth2.googleapis.com/token' => Http::response(['access_token' => 'test-oauth-token'], 200),
        'fcm.googleapis.com/v1/projects/bakawatch-9b315/messages:send' => Http::response([
            'error' => [
                'code'    => 401,
                'message' => 'Third party auth error.',
                'status'  => 'UNAUTHENTICATED',
                'details' => [
                    ['@type' => 'type.googleapis.com/google.firebase.fcm.v1.FcmError', 'errorCode' => 'THIRD_PARTY_AUTH_ERROR'],
                ],
            ],
        ], 401),
    ]);

    $menro = makeInMemoryUser('menro', 'edge-fcm-token');

    $this->actingAs($menro)
        ->postJson('/api/push/test')
        ->assertStatus(500)
        ->assertJsonPath('error_code', 'THIRD_PARTY_AUTH_ERROR');

    Http::assertSentCount(2);
});

test('MangroveMLService retries once on transient 502 and succeeds', function () {
    config(['services.ml.url' => 'https://bakawatch-ml-xgwt.onrender.com']);

    Http::fake([
        'bakawatch-ml-xgwt.onrender.com/' => Http::response(['status' => 'ok'], 200),
        'bakawatch-ml-xgwt.onrender.com/predict' => Http::sequence()
            ->push('Bad Gateway', 502)
            ->push([
                'species'            => 'Sonneratia alba',
                'predicted_species'  => 'Sonneratia alba',
                'confidence'         => 91.5,
                'needs_verification' => false,
                'all_predictions'    => [],
            ], 200),
    ]);

    $img = \Illuminate\Http\UploadedFile::fake()->image('mangrove.jpg');
    $result = app(\App\Services\MangroveMLService::class)->analyze($img, 30);

    expect($result)->toBeArray()
        ->and($result['species'])->toBe('Sonneratia alba')
        ->and($result['confidence'])->toBe(91.5);
});
