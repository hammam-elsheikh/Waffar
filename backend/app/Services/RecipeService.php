<?php

namespace App\Services;

use App\Models\Ingredient;
use App\Models\MenuItem;
use App\Models\Recipe;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Recipes and dish cost. A dish's cost is the sum of its active recipe's
 * ingredients priced at FEFO batch cost; when a branch holds no stock of
 * an ingredient, the ingredient's default cost is used instead so a cost
 * is always computable (the line says which source was used).
 */
class RecipeService
{
    public function __construct(private readonly StockService $stock) {}

    public function activeRecipe(MenuItem $item): ?Recipe
    {
        return $item->activeRecipe();
    }

    /**
     * Dish cost for a menu item in a branch.
     *
     * @return array{has_recipe: bool, menu_item_id: string, branch_id: string|null, version: int|null, lines: array<int, array{ingredient_id: string, ingredient_name: string, qty: float, unit: string, unit_cost: float, cost: float, source: string}>, total_cost: float|null, price: float, margin: float|null, margin_pct: float|null}
     */
    public function dishCost(MenuItem $item, ?string $branchId): array
    {
        $recipe = $this->activeRecipe($item);

        if ($recipe === null) {
            return [
                'has_recipe' => false,
                'menu_item_id' => $item->id,
                'branch_id' => $branchId,
                'version' => null,
                'lines' => [],
                'total_cost' => null,
                'price' => (float) $item->price,
                'margin' => null,
                'margin_pct' => null,
            ];
        }

        $lines = [];
        $total = 0.0;

        foreach ($recipe->items()->with('ingredient.baseUnit')->get() as $recipeItem) {
            $ingredient = $recipeItem->ingredient;
            [$unitCost, $source] = $this->unitCostFor($ingredient, $branchId, (float) $recipeItem->qty);
            $cost = round((float) $recipeItem->qty * $unitCost, 2);
            $total += $cost;

            $lines[] = [
                'ingredient_id' => $ingredient->id,
                'ingredient_name' => $ingredient->name,
                'qty' => (float) $recipeItem->qty,
                'unit' => $ingredient->baseUnit?->name ?? '',
                'unit_cost' => $unitCost,
                'cost' => $cost,
                'source' => $source,
            ];
        }

        $total = round($total, 2);
        $price = (float) $item->price;
        $margin = round($price - $total, 2);

        return [
            'has_recipe' => true,
            'menu_item_id' => $item->id,
            'branch_id' => $branchId,
            'version' => $recipe->version,
            'lines' => $lines,
            'total_cost' => $total,
            'price' => $price,
            'margin' => $margin,
            'margin_pct' => $price > 0 ? round($margin / $price * 100, 2) : null,
        ];
    }

    /** Unit cost of one dish's worth of an ingredient (per-dish cost). */
    public function dishUnitCost(MenuItem $item, ?string $branchId): float
    {
        $cost = $this->dishCost($item, $branchId);

        if (! $cost['has_recipe']) {
            throw ValidationException::withMessages([
                'menu_item_id' => "الطبق «{$item->name}» ملوش وصفة نشطة — عرّف الوصفة الأول.",
            ]);
        }

        return $cost['total_cost'];
    }

    /**
     * Create a new recipe version for a menu item. The previous active
     * version is superseded (is_active flips off); old versions stay
     * readable and stay referenced by the sales that used them.
     */
    public function createVersion(MenuItem $item, array $items, User $user): Recipe
    {
        return DB::transaction(function () use ($item, $items, $user) {
            $version = (int) ($item->recipes()->max('version') ?? 0) + 1;

            $item->recipes()->where('is_active', true)->update(['is_active' => false]);

            $recipe = Recipe::create([
                'menu_item_id' => $item->id,
                'version' => $version,
                'is_active' => true,
                'created_by' => $user->id,
            ]);

            foreach ($items as $recipeItem) {
                $recipe->items()->create([
                    'ingredient_id' => $recipeItem['ingredient_id'],
                    'qty' => $recipeItem['qty'],
                ]);
            }

            return $recipe->fresh(['items.ingredient.baseUnit']);
        });
    }

    /**
     * FEFO unit cost for the quantity a dish needs; falls back to the
     * ingredient's default cost when the branch holds too little stock
     * (a cost must always be computable for pricing and snapshots).
     *
     * @return array{0: float, 1: string}
     */
    private function unitCostFor(Ingredient $ingredient, ?string $branchId, float $qty): array
    {
        if ($branchId === null) {
            return [(float) $ingredient->default_unit_cost, 'default'];
        }

        try {
            return [$this->stock->fefoUnitCost($ingredient, $branchId, $qty), 'fefo'];
        } catch (ValidationException) {
            return [(float) $ingredient->default_unit_cost, 'default'];
        }
    }
}
