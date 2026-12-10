<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\UpdateSettingsRequest;
use App\Services\AuditLogger;
use App\Services\SettingService;
use Illuminate\Http\JsonResponse;

class AdminSettingController extends Controller
{
    public function __construct(
        private readonly SettingService $settings,
        private readonly AuditLogger $audit,
    ) {}

    public function index(): JsonResponse
    {
        return response()->json(['settings' => $this->settings->all()]);
    }

    public function update(UpdateSettingsRequest $request): JsonResponse
    {
        $validated = $request->validated();
        $user = $request->user();

        $this->settings->setMany($validated);

        $this->audit->log($user, 'admin.settings.updated', null, ['keys' => array_keys($validated)], $request);

        return response()->json(['settings' => $this->settings->all()]);
    }
}
