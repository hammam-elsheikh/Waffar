<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\Recipe */
class RecipeResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'menu_item_id' => $this->menu_item_id,
            'menu_item_name' => $this->menuItem?->name,
            'version' => $this->version,
            'is_active' => (bool) $this->is_active,
            'created_by' => $this->createdBy?->full_name,
            'created_at' => $this->created_at?->toDateTimeString(),
            'items' => $this->items->map(fn ($item) => [
                'ingredient_id' => $item->ingredient_id,
                'ingredient_name' => $item->ingredient?->name,
                'unit' => $item->ingredient?->baseUnit?->name ?? '',
                'qty' => (float) $item->qty,
            ])->values()->all(),
        ];
    }
}
