<?php

namespace App\Services;

use App\Enums\MovementType;
use App\Enums\WasteStatus;
use App\Models\InventoryBatch;
use App\Models\InventoryMovement;
use App\Models\WasteRecord;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Automatic waste for expired batches. Food past its expiry date is waste
 * by definition — there is no decision to review — so each overdue batch
 * with stock left becomes an approved waste record (reason: expired),
 * its quantity is deducted, and the owner + branch manager are notified
 * of the loss. Records carry no recorded_by: the system logged them.
 *
 * Runs from the daily scheduler (waffar:expire-batches) and, because the
 * demo hosting has no scheduler service, lazily once a day on the first
 * dashboard/inventory load (runIfDue).
 */
class ExpiredBatchService
{
    public function __construct(
        private readonly AuditLogger $audit,
        private readonly NotificationService $notifications,
    ) {}

    /** Run at most once per day; safe to call on every page load. */
    public function runIfDue(): void
    {
        $key = 'waffar:expiry-check:'.now()->toDateString();

        if (Cache::add($key, true, now()->addDay())) {
            $this->run();
        }
    }

    /**
     * Expire every overdue batch that still holds stock.
     *
     * @return array{batches: int, total_value: float}
     */
    public function run(): array
    {
        $batches = InventoryBatch::query()
            ->where('qty_remaining', '>', 0)
            ->whereDate('expiry_date', '<', now()->toDateString())
            ->with(['ingredient', 'branch'])
            ->orderBy('expiry_date')
            ->get();

        $byBranch = [];

        foreach ($batches as $batch) {
            $record = DB::transaction(function () use ($batch) {
                // Re-read inside the transaction: a concurrent run (or a
                // manual waste log) may have emptied the batch already.
                $fresh = InventoryBatch::query()->lockForUpdate()->find($batch->id);
                if ($fresh === null || (float) $fresh->qty_remaining <= 0) {
                    return null;
                }

                $qty = (float) $fresh->qty_remaining;
                $record = WasteRecord::create([
                    'id' => WasteRecord::nextId(),
                    'branch_id' => $fresh->branch_id,
                    'ingredient_id' => $fresh->ingredient_id,
                    'reason_id' => 'expired',
                    'qty' => $qty,
                    'unit_cost' => (float) $fresh->unit_cost,
                    'gross_value' => round($qty * (float) $fresh->unit_cost, 2),
                    'status' => WasteStatus::Approved,
                    'recorded_by' => null,
                    'deducted_at' => now(),
                    'notes' => 'تسجيل تلقائي — انتهت صلاحية الدفعة.',
                ]);

                $fresh->update(['qty_remaining' => 0]);

                InventoryMovement::create([
                    'batch_id' => $fresh->id,
                    'ingredient_id' => $fresh->ingredient_id,
                    'branch_id' => $fresh->branch_id,
                    'type' => MovementType::Waste,
                    'qty' => -$qty,
                    'unit_cost' => (float) $fresh->unit_cost,
                    'reference_type' => 'waste',
                    'reference_id' => $record->id,
                    'performed_by' => null,
                    'notes' => $record->notes,
                ]);

                return $record;
            });

            if ($record === null) {
                continue;
            }

            $byBranch[$batch->branch_id]['name'] = $batch->branch?->name ?? '';
            $byBranch[$batch->branch_id]['batches'] = ($byBranch[$batch->branch_id]['batches'] ?? 0) + 1;
            $byBranch[$batch->branch_id]['total'] = ($byBranch[$batch->branch_id]['total'] ?? 0) + (float) $record->gross_value;

            $this->audit->log(null, 'waste.auto_expired', $record, [
                'batch_id' => $batch->id,
                'gross_value' => (float) $record->gross_value,
            ]);
        }

        $totalValue = 0.0;
        $totalBatches = 0;
        foreach ($byBranch as $branchId => $summary) {
            $this->notifications->notifyExpiredWaste(
                $branchId,
                $summary['name'],
                $summary['batches'],
                round($summary['total'], 2),
            );
            $totalBatches += $summary['batches'];
            $totalValue += $summary['total'];
        }

        return ['batches' => $totalBatches, 'total_value' => round($totalValue, 2)];
    }
}
