<?php

namespace App\Http\Resources;

use App\Services\StockService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\InventoryBatch
 *
 * Kitchen staff never receive unit_cost (spec §3.2) — enforced here.
 * Status/days_left use the same thresholds as the frontend
 * (utils/dashboard.js): expired < 0, critical ≤ 3, soon ≤ 14, else ok.
 */
class BatchResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $showMoney = $request->user()?->canSeeFinancials() ?? false;
        $stock = app(StockService::class);

        $data = [
            'id' => $this->id,
            'ingredient_id' => $this->ingredient_id,
            'ingredient_name' => $this->ingredient?->name,
            'branch_id' => $this->branch_id,
            'branch_name' => $this->branch?->name,
            'supplier_name' => $this->supplier?->name,
            'qty_received' => $this->qty_received,
            'qty_remaining' => $this->qty_remaining,
            'expiry_date' => $this->expiry_date?->toDateString(),
            'days_left' => $stock->daysLeft($this->expiry_date),
            'status' => $stock->batchStatus($this->resource),
            'received_at' => $this->received_at?->toDateTimeString(),
        ];

        if ($showMoney) {
            $data['unit_cost'] = $this->unit_cost;
        }

        return $data;
    }
}
