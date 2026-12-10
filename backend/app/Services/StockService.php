<?php

namespace App\Services;

use App\Enums\MovementType;
use App\Models\Branch;
use App\Models\Ingredient;
use App\Models\InventoryBatch;
use App\Models\InventoryMovement;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Stock math. On-hand quantity is ALWAYS computed from batches — no
 * stored stock total exists anywhere that could drift.
 *
 * Batch status thresholds mirror the frontend (utils/dashboard.js):
 * expired < 0 days, critical ≤ 3 days, soon ≤ 14 days, otherwise ok.
 */
class StockService
{
    public const EXPIRING_SOON_DAYS = 14;

    public const CRITICAL_DAYS = 3;

    /** Batches with stock left, FEFO order (earliest expiry first). */
    public function batchesForIngredient(string $ingredientId, ?string $branchId): Collection
    {
        return InventoryBatch::query()
            ->where('ingredient_id', $ingredientId)
            ->when($branchId !== null, fn ($query) => $query->where('branch_id', $branchId))
            ->where('qty_remaining', '>', 0)
            ->orderBy('expiry_date')
            ->orderBy('received_at')
            ->get();
    }

    /** On-hand quantity of a material (sum of its batches). */
    public function stockForIngredient(string $ingredientId, ?string $branchId): float
    {
        return (float) InventoryBatch::query()
            ->where('ingredient_id', $ingredientId)
            ->when($branchId !== null, fn ($query) => $query->where('branch_id', $branchId))
            ->where('qty_remaining', '>', 0)
            ->sum('qty_remaining');
    }

    /** Inventory value = Σ qty_remaining × unit_cost over batches. */
    public function inventoryValue(?string $branchId): float
    {
        return (float) InventoryBatch::query()
            ->when($branchId !== null, fn ($query) => $query->where('branch_id', $branchId))
            ->where('qty_remaining', '>', 0)
            ->sum(DB::raw('qty_remaining * unit_cost'));
    }

    public function isBelowPar(Ingredient $ingredient, ?string $branchId): bool
    {
        return $this->stockForIngredient($ingredient->id, $branchId) < $ingredient->par_level;
    }

    /**
     * The inventory summary the Inventory page renders: every material
     * that has batches in scope, with its batches in FEFO order, stock vs
     * par level, and money totals. Money is always computed here; the
     * InventoryResource strips it for kitchen staff.
     *
     * @return array<string, mixed>
     */
    public function inventorySummary(User $user, ?string $branchId): array
    {
        $branchName = $branchId === null
            ? 'كل الفروع'
            : Branch::find($branchId)?->name ?? '';

        // All in-scope batches in ONE query (same filters/order as
        // batchesForIngredient), grouped per ingredient — the summary used
        // to run one batch query per material.
        $batchesByIngredient = InventoryBatch::query()
            ->when($branchId !== null, fn ($query) => $query->where('branch_id', $branchId))
            ->where('qty_remaining', '>', 0)
            ->orderBy('expiry_date')
            ->orderBy('received_at')
            ->with(['branch', 'supplier'])
            ->get()
            ->groupBy('ingredient_id');

        $materials = Ingredient::query()
            ->with(['category', 'baseUnit'])
            ->whereHas('batches', function ($query) use ($branchId) {
                $query->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId))
                    ->where('qty_remaining', '>', 0);
            })
            ->orderBy('name')
            ->get()
            ->map(function (Ingredient $ingredient) use ($batchesByIngredient) {
                $batches = $batchesByIngredient->get($ingredient->id, collect());
                $stock = $batches->sum('qty_remaining');
                $value = $batches->sum(fn (InventoryBatch $batch) => $batch->qty_remaining * $batch->unit_cost);

                return [
                    'ingredient' => $ingredient,
                    'batches' => $batches,
                    'stock' => $stock,
                    'below_par' => $stock < $ingredient->par_level,
                    'expiring_soon' => $batches->contains(fn (InventoryBatch $b) => $this->isExpiringSoon($b)),
                    'value' => round($value, 2),
                ];
            })
            ->values()
            ->all();

        $batchesCount = array_sum(array_map(fn ($m) => count($m['batches']), $materials));
        $totalValue = array_sum(array_map(fn ($m) => $m['value'], $materials));

        return [
            'branch_id' => $branchId,
            'branch_name' => $branchName,
            'show_money' => $user->canSeeFinancials(),
            'show_branch_names' => $branchId === null,
            'materials' => $materials,
            'materials_count' => count($materials),
            'batches_count' => $batchesCount,
            'below_par_count' => count(array_filter($materials, fn ($m) => $m['below_par'])),
            'expiring_soon_count' => count(array_filter($materials, fn ($m) => $m['expiring_soon'])),
            'total_value' => round($totalValue, 2),
        ];
    }

    /** Batches expiring within $days (FEFO order), still holding stock. */
    public function expiringBatches(?string $branchId, int $days = self::EXPIRING_SOON_DAYS): Collection
    {
        return InventoryBatch::query()
            ->with(['ingredient', 'branch', 'supplier'])
            ->when($branchId !== null, fn ($query) => $query->where('branch_id', $branchId))
            ->where('qty_remaining', '>', 0)
            ->whereNotNull('expiry_date')
            ->whereDate('expiry_date', '<=', Carbon::today()->addDays($days))
            ->orderBy('expiry_date')
            ->get();
    }

    /** Days from today to expiry (negative when already expired). */
    public function daysLeft(?Carbon $expiryDate): ?int
    {
        if ($expiryDate === null) {
            return null;
        }

        return Carbon::today()->diffInDays($expiryDate->copy()->startOfDay(), false);
    }

    /** expired / critical / soon / ok — same thresholds as the frontend. */
    public function batchStatus(InventoryBatch $batch): string
    {
        $left = $this->daysLeft($batch->expiry_date ? Carbon::parse($batch->expiry_date) : null);

        if ($left === null) {
            return 'ok';
        }
        if ($left < 0) {
            return 'expired';
        }
        if ($left <= self::CRITICAL_DAYS) {
            return 'critical';
        }
        if ($left <= self::EXPIRING_SOON_DAYS) {
            return 'soon';
        }

        return 'ok';
    }

    public function isExpiringSoon(InventoryBatch $batch): bool
    {
        $left = $this->daysLeft($batch->expiry_date ? Carbon::parse($batch->expiry_date) : null);

        return $left !== null && $left >= 0 && $left <= self::EXPIRING_SOON_DAYS;
    }

    /**
     * Create a batch (used by receipts and seeds). One batch per receipt
     * item; its cost is the cost it was received at.
     */
    public function addBatch(array $data): InventoryBatch
    {
        return InventoryBatch::create([
            'id' => $data['id'] ?? 'b-'.strtolower(substr(md5(uniqid('', true)), 0, 12)),
            'ingredient_id' => $data['ingredient_id'],
            'branch_id' => $data['branch_id'],
            'supplier_id' => $data['supplier_id'] ?? null,
            'purchase_order_id' => $data['purchase_order_id'] ?? null,
            'receipt_id' => $data['receipt_id'] ?? null,
            'qty_received' => $data['qty'],
            'qty_remaining' => $data['qty'],
            'unit_cost' => $data['unit_cost'],
            'expiry_date' => $data['expiry_date'] ?? null,
            'received_at' => $data['received_at'] ?? now(),
        ]);
    }

    /**
     * Weighted-average FEFO cost of a quantity, without deducting anything.
     * Waste records store this as their unit cost at log time. Throws a
     * 422 when the branch does not hold enough stock.
     */
    public function fefoUnitCost(Ingredient $ingredient, string $branchId, float $quantity): float
    {
        if ($quantity <= 0) {
            throw ValidationException::withMessages([
                'qty' => 'الكمية لازم تكون أكبر من صفر.',
            ]);
        }

        $batches = $this->batchesForIngredient($ingredient->id, $branchId);
        $available = $batches->sum('qty_remaining');

        if ($available < $quantity) {
            throw ValidationException::withMessages([
                'qty' => "المخزون المتاح من {$ingredient->name} ({$available}) أقل من الكمية المطلوبة ({$quantity}).",
            ]);
        }

        $remaining = $quantity;
        $totalCost = 0.0;

        foreach ($batches as $batch) {
            if ($remaining <= 0) {
                break;
            }

            $take = min($batch->qty_remaining, $remaining);
            $totalCost += $take * $batch->unit_cost;
            $remaining -= $take;
        }

        return round($totalCost / $quantity, 2);
    }

    /**
     * Deduct a quantity FEFO (earliest expiry first). One movement row per
     * batch touched; the whole deduction is one transaction. Throws a 422
     * when the branch does not hold enough stock.
     *
     * @return array<int, array{batch: InventoryBatch, qty: float}>
     */
    public function deductFefo(
        Ingredient $ingredient,
        string $branchId,
        float $quantity,
        MovementType $type,
        User $user,
        ?string $referenceType = null,
        ?string $referenceId = null,
        ?string $notes = null,
    ): array {
        if ($quantity <= 0) {
            throw ValidationException::withMessages([
                'qty' => 'الكمية لازم تكون أكبر من صفر.',
            ]);
        }

        return DB::transaction(function () use ($ingredient, $branchId, $quantity, $type, $user, $referenceType, $referenceId, $notes) {
            $batches = $this->batchesForIngredient($ingredient->id, $branchId);
            $available = $batches->sum('qty_remaining');

            if ($available < $quantity) {
                throw ValidationException::withMessages([
                    'qty' => "المخزون المتاح من {$ingredient->name} ({$available}) أقل من الكمية المطلوبة ({$quantity}).",
                ]);
            }

            $remaining = $quantity;
            $deductions = [];

            foreach ($batches as $batch) {
                if ($remaining <= 0) {
                    break;
                }

                $take = min($batch->qty_remaining, $remaining);
                $batch->decrement('qty_remaining', $take);
                $remaining -= $take;

                InventoryMovement::create([
                    'batch_id' => $batch->id,
                    'ingredient_id' => $ingredient->id,
                    'branch_id' => $branchId,
                    'type' => $type,
                    'qty' => -$take,
                    'unit_cost' => $batch->unit_cost,
                    'reference_type' => $referenceType,
                    'reference_id' => $referenceId,
                    'performed_by' => $user->id,
                    'notes' => $notes,
                ]);

                $deductions[] = ['batch' => $batch->fresh(), 'qty' => $take];
            }

            return $deductions;
        });
    }
}
