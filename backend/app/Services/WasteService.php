<?php

namespace App\Services;

use App\Enums\MovementType;
use App\Enums\WasteStatus;
use App\Models\Ingredient;
use App\Models\MenuItem;
use App\Models\User;
use App\Models\WasteReason;
use App\Models\WasteRecord;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Waste write operations: log, approve, reject. HTTP concerns (validation,
 * responses) live in the controllers; this service only decides what
 * happens and persists it. Every write is audited (plan rule #3).
 *
 * Stock is deducted only when a record becomes approved — at log time for
 * waste at or below the auto-approve limit, at review time for waste
 * above it. A rejected record deducts nothing.
 */
class WasteService
{
    public function __construct(
        private readonly AuditLogger $audit,
        private readonly BranchScope $branches,
        private readonly StockService $stock,
        private readonly SettingService $settings,
        private readonly NotificationService $notifications,
        private readonly RecipeService $recipes,
    ) {}

    /**
     * Log waste. The unit cost is the FEFO cost of the quantity at log
     * time (the client never sends a price — kitchen staff log waste too
     * and never see prices). Small waste auto-approves and deducts stock
     * right away; big waste waits for a review.
     */
    public function logWaste(array $data, User $user, Request $request): WasteRecord
    {
        $this->branches->ensureAccess($user, $data['branch_id']);

        $ingredient = Ingredient::findOrFail($data['ingredient_id']);
        $qty = (float) $data['qty'];
        $unitCost = $this->stock->fefoUnitCost($ingredient, $data['branch_id'], $qty);
        $grossValue = round($qty * $unitCost, 2);

        $record = DB::transaction(function () use ($data, $user, $ingredient, $unitCost, $grossValue) {
            $record = WasteRecord::create([
                'id' => $this->nextWasteId(),
                'branch_id' => $data['branch_id'],
                'ingredient_id' => $ingredient->id,
                'reason_id' => $data['reason_id'],
                'qty' => $data['qty'],
                'unit_cost' => $unitCost,
                'gross_value' => $grossValue,
                'status' => WasteStatus::Pending,
                'recorded_by' => $user->id,
                'notes' => $data['notes'] ?? null,
            ]);

            if (! $record->requiresReview($this->settings->wasteAutoApproveLimit())) {
                $this->deduct($record, $user);
                $record->update(['status' => WasteStatus::Approved, 'deducted_at' => now()]);
            } else {
                // Big waste waits for a review — the owner and the branch
                // manager get a notification to act on.
                $this->notifications->notifyWasteReview(
                    $record->load(['ingredient.baseUnit', 'reason']),
                );
            }

            return $record->fresh();
        });

        $this->audit->log($user, 'waste.logged', $record, ['gross_value' => $grossValue], $request);

        return $record->load(['ingredient', 'reason', 'branch', 'recordedBy']);
    }

    /**
     * Log wasted dishes. One waste record per recipe line, all sharing a
     * group id plus the menu item and the dish quantity, so the list shows
     * "N × dish" and approval acts on the whole group at once.
     *
     * The auto-approve limit applies to the TOTAL (dish cost × qty), not
     * per line. Every line is priced and stock-checked BEFORE anything is
     * created or deducted, so insufficient stock in any ingredient fails
     * the whole request with 422 and nothing moves.
     *
     * @return array<int, WasteRecord>
     */
    public function logDishWaste(array $data, User $user, Request $request): array
    {
        $this->branches->ensureAccess($user, $data['branch_id']);

        $item = MenuItem::findOrFail($data['menu_item_id']);
        $dishQty = (int) $data['qty'];
        $recipe = $this->recipes->activeRecipe($item);

        if ($recipe === null) {
            throw ValidationException::withMessages([
                'menu_item_id' => "الطبق «{$item->name}» ملوش وصفة نشطة — عرّف الوصفة الأول.",
            ]);
        }

        $lines = [];
        $totalGross = 0.0;
        foreach ($recipe->items()->with('ingredient.baseUnit')->get() as $recipeItem) {
            $ingredient = $recipeItem->ingredient;
            $lineQty = round((float) $recipeItem->qty * $dishQty, 3);
            // fefoUnitCost throws 422 when the branch lacks the stock.
            $unitCost = $this->stock->fefoUnitCost($ingredient, $data['branch_id'], $lineQty);
            $gross = round($lineQty * $unitCost, 2);
            $totalGross += $gross;
            $lines[] = ['ingredient' => $ingredient, 'qty' => $lineQty, 'unit_cost' => $unitCost, 'gross' => $gross];
        }
        $totalGross = round($totalGross, 2);

        $groupId = $this->nextGroupId();
        $needsReview = $totalGross > $this->settings->wasteAutoApproveLimit();

        $records = DB::transaction(function () use ($data, $user, $item, $dishQty, $lines, $groupId, $needsReview) {
            $created = [];
            foreach ($lines as $line) {
                $record = WasteRecord::create([
                    'id' => $this->nextWasteId(),
                    'group_id' => $groupId,
                    'menu_item_id' => $item->id,
                    'dish_qty' => $dishQty,
                    'branch_id' => $data['branch_id'],
                    'ingredient_id' => $line['ingredient']->id,
                    'reason_id' => $data['reason_id'],
                    'qty' => $line['qty'],
                    'unit_cost' => $line['unit_cost'],
                    'gross_value' => $line['gross'],
                    'status' => $needsReview ? WasteStatus::Pending : WasteStatus::Approved,
                    'recorded_by' => $user->id,
                    'notes' => $data['notes'] ?? null,
                    'deducted_at' => $needsReview ? null : now(),
                ]);

                if (! $needsReview) {
                    $this->deduct($record, $user);
                }

                $created[] = $record;
            }

            return $created;
        });

        if ($needsReview) {
            $reason = WasteReason::find($data['reason_id']);
            $this->notifications->notifyDishWasteReview(
                $item,
                $dishQty,
                $totalGross,
                $reason?->label ?? '',
                $data['branch_id'],
            );
        }

        $this->audit->log($user, 'waste.logged', $records[0], [
            'gross_value' => $totalGross,
            'group_id' => $groupId,
            'menu_item_id' => $item->id,
            'dish_qty' => $dishQty,
        ], $request);

        return collect($records)
            ->map(fn (WasteRecord $r) => $r->fresh()->load(['ingredient', 'reason', 'branch', 'recordedBy', 'menuItem']))
            ->all();
    }

    /**
     * Approve a pending record: deduct the stock, then mark it approved.
     * A dish-waste line approves its whole group at once — every line is
     * deducted and approved together.
     */
    public function approveWaste(WasteRecord $record, User $user, ?string $reviewNotes, Request $request): WasteRecord
    {
        $this->branches->ensureAccess($user, $record->branch_id);
        $records = $record->groupRecords();
        foreach ($records as $groupRecord) {
            $this->ensureReviewable($groupRecord);
        }

        DB::transaction(function () use ($records, $user, $reviewNotes) {
            foreach ($records as $groupRecord) {
                $this->deduct($groupRecord, $user);
                $groupRecord->update([
                    'status' => WasteStatus::Approved,
                    'reviewed_by' => $user->id,
                    'reviewed_at' => now(),
                    'review_notes' => $reviewNotes,
                    'deducted_at' => now(),
                ]);
            }
        });

        $this->audit->log($user, 'waste.approved', $record, ['group_id' => $record->group_id], $request);

        return $record->fresh()->load(['ingredient', 'reason', 'branch', 'recordedBy', 'reviewedBy', 'menuItem']);
    }

    /**
     * Reject a pending record: no stock moves, the record just closes.
     * A dish-waste line rejects its whole group at once.
     */
    public function rejectWaste(WasteRecord $record, User $user, ?string $reviewNotes, Request $request): WasteRecord
    {
        $this->branches->ensureAccess($user, $record->branch_id);
        $records = $record->groupRecords();
        foreach ($records as $groupRecord) {
            $this->ensureReviewable($groupRecord);
        }

        foreach ($records as $groupRecord) {
            $groupRecord->update([
                'status' => WasteStatus::Rejected,
                'reviewed_by' => $user->id,
                'reviewed_at' => now(),
                'review_notes' => $reviewNotes,
            ]);
        }

        $this->audit->log($user, 'waste.rejected', $record, ['group_id' => $record->group_id], $request);

        return $record->fresh()->load(['ingredient', 'reason', 'branch', 'recordedBy', 'reviewedBy', 'menuItem']);
    }

    /** Deduct the record's quantity FEFO, one movement row per batch. */
    private function deduct(WasteRecord $record, User $user): void
    {
        $this->stock->deductFefo(
            $record->ingredient,
            $record->branch_id,
            (float) $record->qty,
            MovementType::Waste,
            $user,
            'waste',
            $record->id,
            $record->notes,
        );
    }

    private function ensureReviewable(WasteRecord $record): void
    {
        if (! $record->canBeReviewed()) {
            throw ValidationException::withMessages([
                'status' => 'السجل ده مش مستني مراجعة (حالته: '.$record->status->label().').',
            ]);
        }
    }

    /** Next waste id in the w-## sequence (max + 1, counting trashed rows so a deleted record's id is never reused). */
    private function nextWasteId(): string
    {
        $max = WasteRecord::withTrashed()
            ->where('id', 'like', 'w-%')
            ->get()
            ->map(fn (WasteRecord $record) => (int) ltrim(substr($record->id, 2), '0'))
            ->max();

        return 'w-'.str_pad((string) (($max ?? 0) + 1), 2, '0', STR_PAD_LEFT);
    }

    /** Next dish-waste group id in the wg-## sequence. */
    private function nextGroupId(): string
    {
        $max = WasteRecord::withTrashed()
            ->where('group_id', 'like', 'wg-%')
            ->get()
            ->map(fn (WasteRecord $record) => (int) ltrim(substr((string) $record->group_id, 3), '0'))
            ->max();

        return 'wg-'.str_pad((string) (($max ?? 0) + 1), 2, '0', STR_PAD_LEFT);
    }
}
