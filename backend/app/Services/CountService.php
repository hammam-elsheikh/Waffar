<?php

namespace App\Services;

use App\Enums\CountStatus;
use App\Enums\MovementType;
use App\Models\Ingredient;
use App\Models\InventoryMovement;
use App\Models\StockCount;
use App\Models\User;
use App\Models\VarianceSnapshot;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Stock-count write operations: create, edit, delete, submit, approve.
 * HTTP concerns (validation, responses) live in the controllers; this
 * service only decides what happens and persists it. Every write is
 * audited (plan rule #3).
 *
 * Drafts and pending counts never touch stock. Only approval moves it:
 * a shortage deducts FEFO, a surplus creates an adjustment batch, and a
 * variance snapshot is stored per item.
 */
class CountService
{
    public function __construct(
        private readonly AuditLogger $audit,
        private readonly BranchScope $branches,
        private readonly StockService $stock,
        private readonly SettingService $settings,
        private readonly NotificationService $notifications,
    ) {}

    public function createCount(array $data, User $user, Request $request): StockCount
    {
        $this->branches->ensureAccess($user, $data['branch_id']);

        $number = $this->nextCountNumber();

        $count = DB::transaction(function () use ($data, $user, $number) {
            $count = StockCount::create([
                'id' => 'sc-'.$number,
                'number' => 'SC-'.$number,
                'branch_id' => $data['branch_id'],
                'status' => CountStatus::Draft,
                'created_by' => $user->id,
            ]);

            $this->replaceItems($count, $data['items']);

            return $count;
        });

        $this->audit->log($user, 'count.created', $count, [], $request);

        return $count->fresh()->load('items.ingredient');
    }

    /** Only a draft can be edited — its items are replaced wholesale. */
    public function updateCount(StockCount $count, array $data, User $user, Request $request): StockCount
    {
        $this->branches->ensureAccess($user, $count->branch_id);

        if (! $count->status->canBeEdited()) {
            throw ValidationException::withMessages([
                'status' => 'الجرد ده مش مسودة — مينفعش يتعدّل بعد ما اتبعت.',
            ]);
        }

        DB::transaction(function () use ($count, $data) {
            $this->replaceItems($count, $data['items']);
        });

        $this->audit->log($user, 'count.updated', $count, [], $request);

        return $count->fresh()->load('items.ingredient');
    }

    /** Only a draft can be deleted. */
    public function deleteCount(StockCount $count, User $user, Request $request): void
    {
        $this->branches->ensureAccess($user, $count->branch_id);

        if (! $count->status->canBeEdited()) {
            throw ValidationException::withMessages([
                'status' => 'الجرد ده مش مسودة — مينفعش يتحذف بعد ما اتبعت.',
            ]);
        }

        $count->delete();

        $this->audit->log($user, 'count.deleted', $count, [], $request);
    }

    /** A draft becomes pending_approval — still no stock movement. */
    public function submitCount(StockCount $count, User $user, Request $request): StockCount
    {
        $this->branches->ensureAccess($user, $count->branch_id);

        if (! $count->status->canBeSubmitted()) {
            throw ValidationException::withMessages([
                'status' => 'الجرد ده مش مسودة — مينفعش يتبعت.',
            ]);
        }

        DB::transaction(function () use ($count) {
            $count->update(['status' => CountStatus::PendingApproval, 'submitted_at' => now()]);
            // The owner and the branch manager get a notification to act on.
            $this->notifications->notifyCountSubmitted(
                $count->fresh()->load('branch'),
                $count->items()->count(),
                $this->totalDiffPreview($count),
            );
        });

        $this->audit->log($user, 'count.submitted', $count, [], $request);

        return $count->fresh()->load('items.ingredient');
    }

    /**
     * Approve a submitted count: for every item, compare the counted
     * quantity with the live on-hand stock, adjust the stock to the
     * counted quantity, and store a variance snapshot. One transaction.
     */
    public function approveCount(StockCount $count, User $user, Request $request): StockCount
    {
        $this->branches->ensureAccess($user, $count->branch_id);

        if (! $count->status->canBeApproved()) {
            throw ValidationException::withMessages([
                'status' => 'الجرد ده مش مستني اعتماد (حالته: '.$count->status->label().').',
            ]);
        }

        DB::transaction(function () use ($count, $user) {
            $totalDiff = 0.0;

            foreach ($count->items as $item) {
                $ingredient = $item->ingredient;
                $theoretical = $this->stock->stockForIngredient($ingredient->id, $count->branch_id);
                $counted = (float) $item->counted_qty;
                $variance = VarianceSnapshot::calculate($theoretical, $counted, $this->settings->varianceTolerance());
                $totalDiff += $variance['difference'];

                $this->adjustStock($count, $ingredient, $theoretical, $counted, $user);

                VarianceSnapshot::create([
                    'stock_count_id' => $count->id,
                    'ingredient_id' => $ingredient->id,
                    'theoretical_qty' => $theoretical,
                    'counted_qty' => $counted,
                    'difference' => $variance['difference'],
                    'difference_pct' => $variance['difference_pct'],
                    'exceeds_tolerance' => $variance['exceeds_tolerance'],
                ]);

                $item->update(['theoretical_qty' => $theoretical]);
            }

            $count->update([
                'status' => CountStatus::Approved,
                'approved_by' => $user->id,
                'approved_at' => now(),
            ]);

            // The keeper who submitted it gets a notification.
            $this->notifications->notifyCountApproved(
                $count->fresh()->load('branch'),
                $count->items()->count(),
                round($totalDiff, 3),
            );
        });

        $this->audit->log($user, 'count.approved', $count, [], $request);

        return $count->fresh()->load(['items.ingredient', 'snapshots']);
    }

    /**
     * Move the on-hand stock to the counted quantity: a shortage deducts
     * FEFO, a surplus opens an adjustment batch at the default cost, an
     * exact match moves nothing.
     */
    private function adjustStock(StockCount $count, Ingredient $ingredient, float $theoretical, float $counted, User $user): void
    {
        $difference = round($counted - $theoretical, 3);

        if ($difference < 0) {
            $this->stock->deductFefo(
                $ingredient,
                $count->branch_id,
                -$difference,
                MovementType::Count,
                $user,
                'stock_count',
                $count->id,
            );

            return;
        }

        if ($difference > 0) {
            $batch = $this->stock->addBatch([
                'ingredient_id' => $ingredient->id,
                'branch_id' => $count->branch_id,
                'qty' => $difference,
                'unit_cost' => $ingredient->default_unit_cost,
            ]);

            InventoryMovement::create([
                'batch_id' => $batch->id,
                'ingredient_id' => $ingredient->id,
                'branch_id' => $count->branch_id,
                'type' => MovementType::Count,
                'qty' => $difference,
                'unit_cost' => $ingredient->default_unit_cost,
                'reference_type' => 'stock_count',
                'reference_id' => $count->id,
                'performed_by' => $user->id,
            ]);
        }
    }

    /**
     * Live variance preview for a not-yet-approved count: counted minus
     * the current on-hand stock per item, summed. Same math the resource
     * shows the manager before approving.
     */
    private function totalDiffPreview(StockCount $count): float
    {
        $total = 0.0;
        foreach ($count->items as $item) {
            $total += (float) $item->counted_qty
                - $this->stock->stockForIngredient($item->ingredient_id, $count->branch_id);
        }

        return round($total, 3);
    }

    private function replaceItems(StockCount $count, array $items): void
    {
        $count->items()->delete();

        foreach ($items as $item) {
            $count->items()->create([
                'ingredient_id' => $item['ingredient_id'],
                'counted_qty' => $item['counted_qty'],
            ]);
        }
    }

    /** Next count number in the SC-## sequence (max + 1, counting trashed rows so a deleted count's number is never reused). */
    private function nextCountNumber(): string
    {
        $max = StockCount::withTrashed()
            ->where('number', 'like', 'SC-%')
            ->get()
            ->map(fn (StockCount $count) => (int) ltrim(substr($count->number, 3), '0'))
            ->max();

        return str_pad((string) (($max ?? 0) + 1), 2, '0', STR_PAD_LEFT);
    }
}
