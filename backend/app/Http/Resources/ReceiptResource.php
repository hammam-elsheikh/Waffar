<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\Receipt
 *
 * Kitchen staff never receive unit_cost or total_value (spec §3.2).
 */
class ReceiptResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $showMoney = $request->user()?->canSeeFinancials() ?? false;

        $items = $this->items->map(function ($item) use ($showMoney) {
            $data = [
                'ingredient_id' => $item->ingredient_id,
                'ingredient_name' => $item->ingredient?->name,
                'batch_id' => $item->batch_id,
                'qty' => $item->qty,
                'expiry_date' => $item->expiry_date?->toDateString(),
            ];
            if ($showMoney) {
                $data['unit_cost'] = $item->unit_cost;
            }

            return $data;
        })->values()->all();

        $data = [
            'id' => $this->id,
            'purchase_order_id' => $this->purchase_order_id,
            'purchase_order_number' => $this->purchaseOrder?->number,
            'supplier_id' => $this->supplier_id,
            'supplier_name' => $this->supplier?->name,
            'branch_id' => $this->branch_id,
            'branch_name' => $this->branch?->name,
            'received_by' => $this->receivedBy?->full_name,
            'notes' => $this->notes,
            'items' => $items,
            'created_at' => $this->created_at?->toDateTimeString(),
        ];

        if ($showMoney) {
            $data['total_value'] = round(
                $this->items->sum(fn ($item) => $item->qty * $item->unit_cost),
                2,
            );
        }

        return $data;
    }
}
