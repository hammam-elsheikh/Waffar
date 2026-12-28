<?php

namespace App\Services;

use App\Enums\NotificationType;
use App\Enums\UserRole;
use App\Models\MenuItem;
use App\Models\Notification;
use App\Models\StockCount;
use App\Models\User;
use App\Models\WasteRecord;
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

    /**
     * Event notifications. Only the events that need a human decision
     * create one: waste waiting for review, a count waiting for approval,
     * and a count that was approved. Nothing is created for routine
     * auto-approved waste — there is nothing to act on.
     */
    public function notifyWasteReview(WasteRecord $record): Notification
    {
        $unit = $record->ingredient?->baseUnit?->name ?? '';

        return Notification::create([
            'branch_id' => $record->branch_id,
            'type' => NotificationType::WasteReview,
            'title' => 'هدر جسيم محتاج مراجعة',
            'body' => "{$record->ingredient?->name} — {$this->formatNumber((float) $record->qty)} {$unit} ({$record->reason?->label}) بقيمة {$this->formatNumber((float) $record->gross_value)} ج — مستني اعتمادك أو رفضك.",
            'link' => '/waste',
            'audience' => [UserRole::Owner->value, UserRole::BranchManager->value],
        ]);
    }

    public function notifyDishWasteReview(MenuItem $item, float $dishQty, float $totalGross, string $reasonLabel, string $branchId): Notification
    {
        return Notification::create([
            'branch_id' => $branchId,
            'type' => NotificationType::WasteReview,
            'title' => 'هدر طبق محتاج مراجعة',
            'body' => "{$this->formatNumber($dishQty)} × {$item->name} — {$reasonLabel} بقيمة {$this->formatNumber($totalGross)} ج — مستني اعتمادك أو رفضك.",
            'link' => '/waste',
            'audience' => [UserRole::Owner->value, UserRole::BranchManager->value],
        ]);
    }

    public function notifyCountSubmitted(StockCount $count, int $itemsCount, float $totalDiff): Notification
    {
        return Notification::create([
            'branch_id' => $count->branch_id,
            'type' => NotificationType::Count,
            'title' => "جرد {$count->number} مستني اعتمادك",
            'body' => "{$count->branch?->name} — {$itemsCount} أصناف، الفرق الكلي {$this->formatNumber($totalDiff)} كجم.",
            'link' => '/stock-counts',
            'audience' => [UserRole::Owner->value, UserRole::BranchManager->value],
        ]);
    }

    public function notifyCountApproved(StockCount $count, int $itemsCount, float $totalDiff): Notification
    {
        return Notification::create([
            'branch_id' => $count->branch_id,
            'type' => NotificationType::Count,
            'title' => "تم اعتماد الجرد {$count->number}",
            'body' => "{$count->branch?->name} — {$itemsCount} أصناف، الفرق الكلي {$this->formatNumber($totalDiff)} كجم. المخزون اتعدّل حسب الجرد.",
            'link' => '/stock-counts',
            'audience' => [UserRole::StoreKeeper->value],
        ]);
    }

    /** Expired batches were auto-logged as waste — the loss, for the record. */
    public function notifyExpiredWaste(string $branchId, string $branchName, int $batches, float $totalValue): Notification
    {
        return Notification::create([
            'branch_id' => $branchId,
            'type' => NotificationType::WasteReview,
            'title' => 'هدر تلقائي — صلاحية منتهية',
            'body' => "{$branchName} — {$batches} دفعة انتهت صلاحيتها واتسجّلت هدر تلقائياً بقيمة {$this->formatNumber($totalValue)} ج.",
            'link' => '/waste',
            'audience' => [UserRole::Owner->value, UserRole::BranchManager->value],
        ]);
    }

    /** 1,600 / 372.15 / 2.5 — thousands separated, no trailing zeros. */
    private function formatNumber(float $value): string
    {
        return rtrim(rtrim(number_format($value, 2, '.', ','), '0'), '.');
    }
}
