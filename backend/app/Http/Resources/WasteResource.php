<?php

namespace App\Http\Resources;

use App\Models\WasteRecord;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin WasteRecord
 *
 * Kitchen staff never receive unit_cost or gross_value (spec §3.2) —
 * enforced here, server-side.
 */
class WasteResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $showMoney = $request->user()?->canSeeFinancials() ?? false;

        $data = [
            'id' => $this->id,
            'branch_id' => $this->branch_id,
            'branch_name' => $this->branch?->name,
            'ingredient_id' => $this->ingredient_id,
            'ingredient_name' => $this->ingredient?->name,
            'menu_item_id' => $this->menu_item_id,
            'menu_item_name' => $this->menuItem?->name,
            'dish_qty' => $this->dish_qty !== null ? (float) $this->dish_qty : null,
            'group_id' => $this->group_id,
            'reason_id' => $this->reason_id,
            'reason_label' => $this->reason?->label,
            'qty' => $this->qty,
            'status' => $this->status->value,
            'status_label' => $this->status->label(),
            'recorded_by' => $this->recordedBy?->full_name,
            'reviewed_by' => $this->reviewedBy?->full_name,
            'reviewed_at' => $this->reviewed_at?->toDateTimeString(),
            'review_notes' => $this->review_notes,
            'deducted_at' => $this->deducted_at?->toDateTimeString(),
            'notes' => $this->notes,
            'created_at' => $this->created_at?->toDateTimeString(),
        ];

        if ($showMoney) {
            $data['unit_cost'] = $this->unit_cost;
            $data['gross_value'] = $this->gross_value;
        }

        return $data;
    }
}
