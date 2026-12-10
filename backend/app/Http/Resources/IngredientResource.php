<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\Ingredient
 *
 * Stock/value are computed from the batches the controller eager-loaded,
 * already constrained to the branch the request is scoped to. Kitchen
 * staff never receive unit_cost or value (spec §3.2) — enforced here,
 * server-side, not by hiding UI.
 */
class IngredientResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $showMoney = $request->user()?->canSeeFinancials() ?? false;
        $batches = $this->relationLoaded('batches') ? $this->batches : $this->batches()->get();
        $stock = $batches->where('qty_remaining', '>', 0)->sum('qty_remaining');
        $value = $batches->sum(fn ($batch) => $batch->qty_remaining * $batch->unit_cost);

        $data = [
            'id' => $this->id,
            'name' => $this->name,
            'category' => $this->category?->name,
            'category_id' => $this->category_id,
            'base_unit' => $this->baseUnit?->name,
            'base_unit_id' => $this->base_unit_id,
            'par_level' => $this->par_level,
            'stock' => $stock,
            'below_par' => $stock < $this->par_level,
        ];

        if ($showMoney) {
            $data['unit_cost'] = $this->default_unit_cost;
            $data['value'] = round($value, 2);
        }

        return $data;
    }
}
