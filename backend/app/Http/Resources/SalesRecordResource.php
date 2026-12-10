<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\SalesRecord
 *
 * Kitchen staff never receive prices or costs (spec §3.2) — enforced
 * here, server-side.
 */
class SalesRecordResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $showMoney = $request->user()?->canSeeFinancials() ?? false;

        $data = [
            'id' => $this->id,
            'branch_id' => $this->branch_id,
            'branch_name' => $this->branch?->name,
            'menu_item_id' => $this->menu_item_id,
            'menu_item_name' => $this->menuItem?->name,
            'recipe_id' => $this->recipe_id,
            'recipe_version' => $this->recipe?->version,
            'qty' => (float) $this->qty,
            'sold_on' => $this->sold_on?->toDateString(),
            'recorded_by' => $this->recordedBy?->full_name,
            'created_at' => $this->created_at?->toDateTimeString(),
        ];

        if ($showMoney) {
            $data['unit_price'] = (float) $this->unit_price;
            $data['unit_cost'] = (float) $this->unit_cost;
            $data['total_price'] = (float) $this->total_price;
            $data['total_cost'] = (float) $this->total_cost;
        }

        return $data;
    }
}
