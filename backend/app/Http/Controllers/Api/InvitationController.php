<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\AcceptInvitationRequest;
use App\Http\Resources\InvitationResource;
use App\Http\Resources\UserResource;
use App\Services\AuthService;
use Illuminate\Http\JsonResponse;
use Symfony\Component\HttpFoundation\Response;

class InvitationController extends Controller
{
    public function __construct(
        private readonly AuthService $auth,
    ) {}

    public function show(string $token): JsonResponse
    {
        $invite = $this->auth->findInvitationOrFail($token);

        return response()->json(new InvitationResource($invite->load('branch')));
    }

    public function accept(AcceptInvitationRequest $request, string $token): JsonResponse
    {
        $invite = $this->auth->findInvitationOrFail($token);
        $user = $this->auth->acceptInvitation($invite, $request->validated('password'), $request);

        return response()->json(['user' => new UserResource($user->load('branch'))], Response::HTTP_CREATED);
    }
}
