<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\FcmService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PushTestController extends Controller
{
    public function send(Request $request): JsonResponse
    {
        $token = $request->user()->fcm_token ?? null;
        if (! $token) {
            return response()->json([
                'message' => 'No FCM token registered for this user. Make sure you are logged in on a device that has allowed notifications.',
            ], 422);
        }

        $fcm    = app(FcmService::class);
        $result = $fcm->sendToDevice(
            $token,
            'BAKAWATCH Test 🌿',
            'Push notification is working!',
            ['type' => 'test']
        );

        if ($result) {
            return response()->json(['message' => 'Test push sent successfully.']);
        }

        $errorCode = $fcm->getLastErrorCode();
        $errorMsg  = $fcm->getLastError() ?? 'FCM send failed. Check server logs for details.';

        // Only clear the token when FCM says the token itself is gone/invalid.
        // INVALID_ARGUMENT means a bad payload (not a bad token) — don't clear.
        if (in_array($errorCode, ['UNREGISTERED', 'NOT_FOUND'], true)) {
            $request->user()->update(['fcm_token' => null]);

            return response()->json([
                'message'    => 'Your saved push token was invalid or expired and has been cleared. Refresh the page to register a new token, then try Test Push again.',
                'error_code' => $errorCode,
                'details'    => $errorMsg,
            ], 422);
        }

        return response()->json([
            'message'    => $errorMsg,
            'error_code' => $errorCode,
        ], 500);
    }
}
