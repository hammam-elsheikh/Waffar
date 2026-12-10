<?php

namespace App\Services;

use App\Models\User;

/**
 * Branch scoping — the plan's rule #1: branch scope on every query.
 * Owner/admin see all branches; everyone else sees only their own.
 * Any cross-branch access is a 403.
 */
class BranchScope
{
    /**
     * Resolve the branch a read query is scoped to.
     * Returns null for "all branches" (owner/admin only). An explicit
     * request for another branch — or for 'all' — from a branch-scoped
     * user is a 403, not a silent downgrade.
     */
    public function resolveForRead(User $user, ?string $requestedBranchId): ?string
    {
        if ($requestedBranchId === null) {
            return $user->canAccessAllBranches() ? null : $user->branch_id;
        }

        if ($requestedBranchId === 'all') {
            if (! $user->canAccessAllBranches()) {
                abort(403, 'معندكش صلاحية تشوف بيانات كل الفروع.');
            }

            return null;
        }

        $this->ensureAccess($user, $requestedBranchId);

        return $requestedBranchId;
    }

    /** Abort with 403 unless the user may touch this branch. */
    public function ensureAccess(User $user, string $branchId): void
    {
        if ($user->canAccessAllBranches() || $user->branch_id === $branchId) {
            return;
        }

        abort(403, 'معندكش صلاحية تشوف بيانات الفرع ده.');
    }
}
