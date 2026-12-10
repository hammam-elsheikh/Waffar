<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\AuditLogResource;
use App\Services\AdminService;
use App\Services\BranchScope;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminAuditLogController extends Controller
{
    public function __construct(
        private readonly AdminService $admin,
        private readonly BranchScope $scope,
    ) {}

    public function index(Request $request): JsonResponse
    {
        // Branch-scoped readers (managers) see only their own branch's
        // rows; an explicit request for another branch — or 'all' — is a 403.
        $filters = $request->only([
            'user_id', 'branch_id', 'action', 'date_from', 'date_to', 'per_page',
        ]);
        $filters['branch_id'] = $this->scope->resolveForRead($request->user(), $request->input('branch_id'));

        $logs = $this->admin->auditLog($filters);

        return response()->json([
            'audit_logs' => AuditLogResource::collection($logs),
            'audit_logs_count' => $logs->total(),
            'pagination' => [
                'current_page' => $logs->currentPage(),
                'last_page' => $logs->lastPage(),
                'per_page' => $logs->perPage(),
                'total' => $logs->total(),
            ],
        ]);
    }
}
