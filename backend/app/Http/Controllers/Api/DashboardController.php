<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\BranchScope;
use App\Services\DashboardService;
use App\Services\ExpiredBatchService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** One call for the role dashboards — the role is resolved server-side. */
class DashboardController extends Controller
{
    public function __construct(
        private readonly DashboardService $dashboard,
        private readonly BranchScope $branches,
        private readonly ExpiredBatchService $expiry,
    ) {}

    public function show(Request $request): JsonResponse
    {
        // Once a day, overdue batches become automatic waste before the
        // numbers are computed (no scheduler service on the demo host).
        $this->expiry->runIfDue();

        $branchId = $this->branches->resolveForRead($request->user(), $request->query('branch_id'));

        return response()->json([
            'dashboard' => $this->dashboard->forUser($request->user(), $branchId),
        ]);
    }
}
