<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreUserRequest;
use App\Http\Requests\Admin\UpdateUserRequest;
use App\Http\Resources\AdminUserResource;
use App\Models\User;
use App\Services\AdminService;
use App\Services\BranchScope;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class AdminUserController extends Controller
{
    public function __construct(
        private readonly AdminService $admin,
        private readonly BranchScope $scope,
    ) {}

    public function index(Request $request): JsonResponse
    {
        // Branch-scoped readers (managers) see only their own branch;
        // an explicit request for another branch — or 'all' — is a 403.
        $branchId = $this->scope->resolveForRead($request->user(), $request->input('branch_id'));

        $users = User::query()
            ->with('branch')
            ->when($request->filled('role'), fn ($q) => $q->where('role', $request->input('role')))
            ->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId))
            ->orderBy('full_name')
            ->paginate(15);

        return response()->json([
            'users' => AdminUserResource::collection($users),
            'users_count' => $users->total(),
            'pagination' => [
                'current_page' => $users->currentPage(),
                'last_page' => $users->lastPage(),
                'per_page' => $users->perPage(),
                'total' => $users->total(),
            ],
        ]);
    }

    public function store(StoreUserRequest $request): JsonResponse
    {
        $user = $this->admin->createUser($request->validated(), $request->user(), $request);

        return response()->json(['user' => new AdminUserResource($user)], Response::HTTP_CREATED);
    }

    public function show(Request $request, User $user): JsonResponse
    {
        // Branch-scoped readers see only users of their own branch.
        // Owner/admin accounts (no branch) are never visible to a manager.
        $actor = $request->user();
        if (! $actor->canAccessAllBranches() && $user->branch_id !== $actor->branch_id) {
            abort(403, 'معندكش صلاحية تشوف بيانات الفرع ده.');
        }

        return response()->json(['user' => new AdminUserResource($user->load('branch'))]);
    }

    public function update(UpdateUserRequest $request, User $user): JsonResponse
    {
        $user = $this->admin->updateUser($user, $request->validated(), $request->user(), $request);

        return response()->json(['user' => new AdminUserResource($user)]);
    }

    public function destroy(User $user, Request $request): Response
    {
        $this->admin->deleteUser($user, $request->user(), $request);

        return response()->noContent();
    }
}
