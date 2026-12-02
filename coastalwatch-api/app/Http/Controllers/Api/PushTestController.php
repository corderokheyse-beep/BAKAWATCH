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

        $result = $fcm->sendToDevice($token, 'BAKAWATCH Test 🌿', 'Push notification is working!', ['type' => 'test']);

        if ($result) {
            return response()->json(['message' => 'Test push sent successfully.']);
        }

        return response()->json(['message' => 'FCM send failed. Check server logs for details (OAuth2 token exchange may have failed).'], 500);
    }
}
