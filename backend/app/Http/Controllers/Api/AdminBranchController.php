<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreBranchRequest;
use App\Http\Requests\Admin\UpdateBranchRequest;
use App\Http\Resources\BranchResource;
use App\Models\Branch;
use App\Services\AdminService;
use App\Services\BranchScope;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class AdminBranchController extends Controller
{
    public function __construct(
        private readonly AdminService $admin,
        private readonly BranchScope $scope,
    ) {}

    public function index(Request $request): JsonResponse
    {
        // Branch-scoped readers (managers) see only their own branch.
        $branchId = $this->scope->resolveForRead($request->user(), null);

        return response()->json([
            'branches' => BranchResource::collection($this->scope->branchesInScope($branchId)),
        ]);
    }

    public function store(StoreBranchRequest $request): JsonResponse
    {
        $branch = $this->admin->createBranch($request->validated(), $request->user(), $request);

        return response()->json(['branch' => new BranchResource($branch)], Response::HTTP_CREATED);
    }

    public function show(Request $request, Branch $branch): JsonResponse
    {
        $this->scope->ensureAccess($request->user(), $branch->id);

        return response()->json(['branch' => new BranchResource($branch)]);
    }

    public function update(UpdateBranchRequest $request, Branch $branch): JsonResponse
    {
        $branch = $this->admin->updateBranch($branch, $request->validated(), $request->user(), $request);

        return response()->json(['branch' => new BranchResource($branch)]);
    }

    public function destroy(Branch $branch, Request $request): Response
    {
        $this->admin->deleteBranch($branch, $request->user(), $request);

        return response()->noContent();
    }
}
