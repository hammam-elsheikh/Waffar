<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\MenuItem
 *
 * Kitchen staff may see menu names (the kitchen dashboard shows them)
 * but never prices (spec §3.2) — enforced here, server-side.
 */
class MenuItemResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $showMoney = $request->user()?->canSeeFinancials() ?? false;

        $data = [
            'id' => $this->id,
            'name' => $this->name,
            'category' => $this->category,
            'active_recipe_version' => $this->whenLoaded('recipes', fn () => $this->recipes->firstWhere('is_active', true)?->version),
        ];

        if ($showMoney) {
            $data['price'] = $this->price;
        }

        return $data;
    }
}
