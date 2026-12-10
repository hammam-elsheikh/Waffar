<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\InventoryMovement
 *
 * Kitchen staff never receive unit_cost (spec §3.2).
 */
class MovementResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $showMoney = $request->user()?->canSeeFinancials() ?? false;

        $data = [
            'id' => $this->id,
            'batch_id' => $this->batch_id,
            'ingredient_id' => $this->ingredient_id,
            'ingredient_name' => $this->ingredient?->name,
            'branch_id' => $this->branch_id,
            'branch_name' => $this->branch?->name,
            'type' => $this->type->value,
            'type_label' => $this->type->label(),
            'qty' => $this->qty,
            'reference_type' => $this->reference_type,
            'reference_id' => $this->reference_id,
            'performed_by' => $this->performedBy?->full_name,
            'notes' => $this->notes,
            'created_at' => $this->created_at?->toDateTimeString(),
        ];

        if ($showMoney) {
            $data['unit_cost'] = $this->unit_cost;
        }

        return $data;
    }
}
