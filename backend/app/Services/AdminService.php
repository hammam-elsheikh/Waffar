<?php

namespace App\Services;

use App\Enums\PurchaseOrderStatus;
use App\Enums\UserRole;
use App\Models\AuditLog;
use App\Models\Branch;
use App\Models\InventoryBatch;
use App\Models\PurchaseOrder;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

/**
 * Admin domain (Phase 5): users, branches, audit-log reads. HTTP concerns
 * (validation, responses) live in the controllers; this service only
 * decides what happens and persists it. Every write is audited.
 *
 * Role rules (plan):
 * - only the owner can create or assign the owner role;
 * - an admin manages non-owner users (any role except owner);
 * - nobody can delete or demote themselves;
 * - the last owner can never be deleted or demoted.
 */
class AdminService
{
    public function __construct(
        private readonly AuditLogger $audit,
    ) {}

    // ------------------------------------------------------------------
    // Users
    // ------------------------------------------------------------------

    public function createUser(array $data, User $actor, Request $request): User
    {
        $role = UserRole::from($data['role']);
        $this->ensureMayAssignRole($actor, $role);

        $user = User::create([
            'full_name' => $data['full_name'],
            'email' => $data['email'],
            'password' => $data['password'], // 'hashed' cast hashes it
            'role' => $role,
            'branch_id' => $this->branchForRole($role, $data['branch_id'] ?? null),
        ]);

        $this->audit->log($actor, 'admin.user.created', $user, ['role' => $role->value], $request);

        return $user->load('branch');
    }

    public function updateUser(User $user, array $data, User $actor, Request $request): User
    {
        if (isset($data['role'])) {
            $role = UserRole::from($data['role']);
            $this->ensureMayAssignRole($actor, $role);
            $this->ensureNotSelfRoleChange($actor, $user);
            $this->ensureNotLastOwnerDemotion($user, $role);
        }

        $updates = array_intersect_key($data, array_flip(['full_name', 'email']));

        if (isset($data['role'])) {
            $updates['role'] = $data['role'];
            $updates['branch_id'] = $this->branchForRole(
                UserRole::from($data['role']),
                $data['branch_id'] ?? $user->branch_id,
            );
        } elseif (array_key_exists('branch_id', $data)) {
            $updates['branch_id'] = $this->branchForRole($user->role, $data['branch_id']);
        }

        if (isset($data['password'])) {
            $updates['password'] = $data['password']; // 'hashed' cast hashes it
        }

        $user->update($updates);

        $this->audit->log($actor, 'admin.user.updated', $user, ['changed' => array_keys($updates)], $request);

        return $user->fresh()->load('branch');
    }

    public function deleteUser(User $user, User $actor, Request $request): void
    {
        if ($actor->is($user)) {
            throw ValidationException::withMessages(['user' => 'مينفعش تحذف حسابك انت.']);
        }

        $this->ensureNotLastOwnerDeletion($user);

        $user->delete();

        $this->audit->log($actor, 'admin.user.deleted', $user, [], $request);
    }

    // ------------------------------------------------------------------
    // Branches
    // ------------------------------------------------------------------

    public function createBranch(array $data, User $actor, Request $request): Branch
    {
        $branch = Branch::create([
            'id' => $data['id'],
            'name' => $data['name'],
        ]);

        $this->audit->log($actor, 'admin.branch.created', $branch, [], $request);

        return $branch;
    }

    public function updateBranch(Branch $branch, array $data, User $actor, Request $request): Branch
    {
        $branch->update(['name' => $data['name']]);

        $this->audit->log($actor, 'admin.branch.updated', $branch, [], $request);

        return $branch->fresh();
    }

    public function deleteBranch(Branch $branch, User $actor, Request $request): void
    {
        $blockers = $this->branchDeleteBlockers($branch);

        if ($blockers !== []) {
            throw ValidationException::withMessages([
                'branch' => 'الفرع ده لسه مستخدم ('.implode('، ', $blockers).') — مينفعش يتمسح.',
            ]);
        }

        $branch->delete();

        $this->audit->log($actor, 'admin.branch.deleted', $branch, [], $request);
    }

    /** Human-readable reasons a branch cannot be deleted (empty = deletable). */
    public function branchDeleteBlockers(Branch $branch): array
    {
        $blockers = [];

        $users = User::where('branch_id', $branch->id)->count();
        if ($users > 0) {
            $blockers[] = "{$users} مستخدم";
        }

        $batches = InventoryBatch::where('branch_id', $branch->id)->count();
        if ($batches > 0) {
            $blockers[] = "{$batches} دفعة مخزون";
        }

        $openOrders = PurchaseOrder::where('branch_id', $branch->id)
            ->whereIn('status', [
                PurchaseOrderStatus::Draft,
                PurchaseOrderStatus::Sent,
                PurchaseOrderStatus::PartiallyReceived,
            ])
            ->count();
        if ($openOrders > 0) {
            $blockers[] = "{$openOrders} طلب شراء مفتوح";
        }

        return $blockers;
    }

    // ------------------------------------------------------------------
    // Audit log (read-only — rows are written by AuditLogger in Phases 1–4)
    // ------------------------------------------------------------------

    /** @param array{user_id?: int, branch_id?: string, action?: string, date_from?: string, date_to?: string, per_page?: int} $filters */
    public function auditLog(array $filters): LengthAwarePaginator
    {
        return AuditLog::query()
            ->with('user:id,full_name,email,role,branch_id')
            ->when(isset($filters['user_id']), fn ($q) => $q->where('user_id', $filters['user_id']))
            ->when(isset($filters['action']), fn ($q) => $q->where('action', $filters['action']))
            ->when(isset($filters['date_from']), fn ($q) => $q->whereDate('created_at', '>=', $filters['date_from']))
            ->when(isset($filters['date_to']), fn ($q) => $q->whereDate('created_at', '<=', $filters['date_to']))
            ->when(isset($filters['branch_id']), function ($q) use ($filters) {
                // Audit rows carry no branch of their own — filter by the
                // acting user's branch.
                $q->whereHas('user', fn ($u) => $u->where('branch_id', $filters['branch_id']));
            })
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($filters['per_page'] ?? 15);
    }

    // ------------------------------------------------------------------
    // Role guards
    // ------------------------------------------------------------------

    private function ensureMayAssignRole(User $actor, UserRole $role): void
    {
        if ($role === UserRole::Owner && $actor->role !== UserRole::Owner) {
            throw ValidationException::withMessages([
                'role' => 'دور المالك بيعينه المالك بس.',
            ]);
        }
    }

    private function ensureNotSelfRoleChange(User $actor, User $target): void
    {
        if ($actor->is($target)) {
            throw ValidationException::withMessages([
                'role' => 'مينفعش تغيّر دورك انت.',
            ]);
        }
    }

    private function ensureNotLastOwnerDemotion(User $user, UserRole $newRole): void
    {
        if ($user->role === UserRole::Owner && $newRole !== UserRole::Owner && $this->ownerCount() <= 1) {
            throw ValidationException::withMessages([
                'role' => 'ده آخر مالك في النظام — مينفعش يتغيّر دوره.',
            ]);
        }
    }

    private function ensureNotLastOwnerDeletion(User $user): void
    {
        if ($user->role === UserRole::Owner && $this->ownerCount() <= 1) {
            throw ValidationException::withMessages([
                'user' => 'ده آخر مالك في النظام — مينفعش يتمسح.',
            ]);
        }
    }

    private function ownerCount(): int
    {
        return User::where('role', UserRole::Owner)->count();
    }

    /** Branch roles need a branch; owner/admin never have one. */
    private function branchForRole(UserRole $role, ?string $branchId): ?string
    {
        return $role->requiresBranch() ? $branchId : null;
    }
}
