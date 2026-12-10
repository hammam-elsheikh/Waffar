<?php

namespace App\Services;

use App\Models\Notification;
use App\Models\User;
use Illuminate\Support\Collection;

class NotificationService
{
    public function __construct(private readonly BranchScope $branches) {}

    /** Notifications visible to the user in the resolved branch scope. */
    public function listFor(User $user, ?string $branchId): Collection
    {
        return Notification::query()
            ->visibleTo($user->role)
            ->when($branchId !== null, fn ($query) => $query->where('branch_id', $branchId))
            ->orderByDesc('created_at')
            ->get();
    }

    public function unreadCount(User $user, ?string $branchId): int
    {
        return Notification::query()
            ->visibleTo($user->role)
            ->when($branchId !== null, fn ($query) => $query->where('branch_id', $branchId))
            ->whereNull('read_at')
            ->count();
    }

    /**
     * Mark one notification read, or all visible ones. A user can only
     * touch notifications in their own branch scope.
     */
    public function markRead(User $user, ?string $branchId, ?int $id, bool $all): int
    {
        $query = Notification::query()
            ->visibleTo($user->role)
            ->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId))
            ->whereNull('read_at');

        if (! $all) {
            $query->where('id', $id);
        }

        return $query->update(['read_at' => now()]);
    }
}
