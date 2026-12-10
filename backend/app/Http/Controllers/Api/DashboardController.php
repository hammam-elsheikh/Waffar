<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\BranchScope;
use App\Services\DashboardService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** One call for the role dashboards — the role is resolved server-side. */
class DashboardController extends Controller
{
    public function __construct(
        private readonly DashboardService $dashboard,
        private readonly BranchScope $branches,
    ) {}

    public function show(Request $request): JsonResponse
    {
        $branchId = $this->branches->resolveForRead($request->user(), $request->query('branch_id'));

        return response()->json([
            'dashboard' => $this->dashboard->forUser($request->user(), $branchId),
        ]);
    }
}
