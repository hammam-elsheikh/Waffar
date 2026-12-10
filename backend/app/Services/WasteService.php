<?php

namespace App\Services;

use App\Enums\MovementType;
use App\Enums\WasteStatus;
use App\Models\Ingredient;
use App\Models\User;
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
            }

            return $record->fresh();
        });

        $this->audit->log($user, 'waste.logged', $record, ['gross_value' => $grossValue], $request);

        return $record->load(['ingredient', 'reason', 'branch', 'recordedBy']);
    }

    /** Approve a pending record: deduct the stock, then mark it approved. */
    public function approveWaste(WasteRecord $record, User $user, ?string $reviewNotes, Request $request): WasteRecord
    {
        $this->branches->ensureAccess($user, $record->branch_id);
        $this->ensureReviewable($record);

        DB::transaction(function () use ($record, $user, $reviewNotes) {
            $this->deduct($record, $user);
            $record->update([
                'status' => WasteStatus::Approved,
                'reviewed_by' => $user->id,
                'reviewed_at' => now(),
                'review_notes' => $reviewNotes,
                'deducted_at' => now(),
            ]);
        });

        $this->audit->log($user, 'waste.approved', $record, [], $request);

        return $record->fresh()->load(['ingredient', 'reason', 'branch', 'recordedBy', 'reviewedBy']);
    }

    /** Reject a pending record: no stock moves, the record just closes. */
    public function rejectWaste(WasteRecord $record, User $user, ?string $reviewNotes, Request $request): WasteRecord
    {
        $this->branches->ensureAccess($user, $record->branch_id);
        $this->ensureReviewable($record);

        $record->update([
            'status' => WasteStatus::Rejected,
            'reviewed_by' => $user->id,
            'reviewed_at' => now(),
            'review_notes' => $reviewNotes,
        ]);

        $this->audit->log($user, 'waste.rejected', $record, [], $request);

        return $record->fresh()->load(['ingredient', 'reason', 'branch', 'recordedBy', 'reviewedBy']);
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
}
