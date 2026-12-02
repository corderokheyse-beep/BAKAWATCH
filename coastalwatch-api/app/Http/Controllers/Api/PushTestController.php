<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\FcmService;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;

class PushTestController extends Controller
{
    public function send(Request $request): JsonResponse
    {
        $token = $request->user()->fcm_token ?? null;
        if (! $token) {
            return response()->json(['message' => 'No FCM token registered for this user. Make sure you are logged in on a device that has allowed notifications.'], 422);
        }

        $fcm    = app(FcmService::class);

        // Diagnose credential availability before sending
        $credJson = env('FIREBASE_CREDENTIALS_JSON', '');
        $credPath = env('FIREBASE_CREDENTIALS', '');
        if (empty($credJson) && (empty($credPath) || ! file_exists($credPath))) {
            return response()->json(['message' => 'Firebase credentials not configured. Set FIREBASE_CREDENTIALS_JSON on the server.'], 500);
        }
        if (! empty($credJson)) {
            $parsed = json_decode($credJson, true);
            if (! $parsed) {
                return response()->json(['message' => 'FIREBASE_CREDENTIALS_JSON is set but is not valid JSON. Check for escaped quotes or line breaks.'], 500);
            }
        }

        $result = $fcm->sendToDevice($token, 'BAKAWATCH Test', 'Push notification is working! 🌿', ['type' => 'test']);

        if ($result) {
            return response()->json(['message' => 'Test push sent successfully.']);
        }

        return response()->json(['message' => 'FCM send failed. Check server logs for details (OAuth2 token exchange may have failed).'], 500);
    }
}
