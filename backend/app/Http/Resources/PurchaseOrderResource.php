<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\PurchaseOrder
 *
 * Kitchen staff never receive unit_cost or total_value (spec §3.2).
 */
class PurchaseOrderResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $showMoney = $request->user()?->canSeeFinancials() ?? false;

        $items = $this->items->map(function ($item) use ($showMoney) {
            $data = [
                'ingredient_id' => $item->ingredient_id,
                'ingredient_name' => $item->ingredient?->name,
                'qty' => $item->qty,
                'received_qty' => $item->received_qty,
            ];
            if ($showMoney) {
                $data['unit_cost'] = $item->unit_cost;
            }

            return $data;
        })->values()->all();

        $data = [
            'id' => $this->id,
            'number' => $this->number,
            'supplier_id' => $this->supplier_id,
            'supplier_name' => $this->supplier?->name,
            'branch_id' => $this->branch_id,
            'branch_name' => $this->branch?->name,
            'status' => $this->status->value,
            'status_label' => $this->status->label(),
            'expected_date' => $this->expected_date?->toDateString(),
            'notes' => $this->notes,
            'items' => $items,
            'created_at' => $this->created_at?->toDateTimeString(),
        ];

        if ($showMoney) {
            $data['total_value'] = round($this->totalValue(), 2);
        }

        return $data;
    }
}
