<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\ForgotPasswordRequest;
use App\Http\Requests\Auth\ResetPasswordRequest;
use App\Http\Resources\UserResource;
use App\Services\AuthService;
use Illuminate\Http\JsonResponse;

class PasswordResetController extends Controller
{
    public function __construct(
        private readonly AuthService $auth,
    ) {}

    public function forgot(ForgotPasswordRequest $request): JsonResponse
    {
        $this->auth->requestPasswordReset($request->validated('email'), $request);

        return response()->json([
            'message' => 'لو البريد ده مسجّل عندنا، هتوصلك رسالة فيها رابط إعادة التعيين.',
        ]);
    }

    public function verify(string $token): JsonResponse
    {
        return response()->json(['email' => $this->auth->verifyResetToken($token)]);
    }

    public function reset(ResetPasswordRequest $request): JsonResponse
    {
        $user = $this->auth->resetPassword($request->validated(), $request);

        return response()->json(['user' => new UserResource($user->load('branch'))]);
    }
}
