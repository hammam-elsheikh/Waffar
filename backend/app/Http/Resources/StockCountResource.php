<?php

namespace App\Http\Resources;

use App\Models\StockCount;
use App\Models\VarianceSnapshot;
use App\Services\SettingService;
use App\Services\StockService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin StockCount
 *
 * Variance per item comes from the stored snapshot once the count is
 * approved; before that it is a live preview against the current stock,
 * so the manager sees the variance before approving. `variance_final`
 * tells the reader which one it is.
 */
class StockCountResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $stock = app(StockService::class);
        $final = $this->isApproved();

        $items = $this->items->map(function ($item) use ($stock, $final) {
            $theoretical = $final
                ? (float) $item->theoretical_qty
                : $stock->stockForIngredient($item->ingredient_id, $this->branch_id);

            $variance = VarianceSnapshot::calculate(
                $theoretical,
                (float) $item->counted_qty,
                app(SettingService::class)->varianceTolerance(),
            );

            return [
                'ingredient_id' => $item->ingredient_id,
                'ingredient_name' => $item->ingredient?->name,
                'base_unit' => $item->ingredient?->baseUnit?->name,
                'counted_qty' => $item->counted_qty,
                'theoretical_qty' => $final ? $item->theoretical_qty : null,
                'difference' => $variance['difference'],
                'difference_pct' => $variance['difference_pct'],
                'exceeds_tolerance' => $variance['exceeds_tolerance'],
            ];
        })->values()->all();

        return [
            'id' => $this->id,
            'number' => $this->number,
            'branch_id' => $this->branch_id,
            'branch_name' => $this->branch?->name,
            'status' => $this->status->value,
            'status_label' => $this->status->label(),
            'created_by' => $this->createdBy?->full_name,
            'submitted_at' => $this->submitted_at?->toDateTimeString(),
            'approved_by' => $this->approvedBy?->full_name,
            'approved_at' => $this->approved_at?->toDateTimeString(),
            'items' => $items,
            'items_count' => count($items),
            'total_diff' => round(array_sum(array_column($items, 'difference')), 3),
            'variance_final' => $final,
            'created_at' => $this->created_at?->toDateTimeString(),
        ];
    }
}
