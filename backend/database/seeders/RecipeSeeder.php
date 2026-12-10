<?php

namespace Database\Seeders;

use App\Models\MenuItem;
use App\Models\Recipe;
use App\Models\User;
use Illuminate\Database\Seeder;

/**
 * Version 1 recipes for the 6 menu items, built from the 12 seeded
 * materials. The chicken burger uses exactly 0.2 kg chicken — the spec
 * §13 demo scenario (500 burgers = 100 kg chicken) depends on it.
 */
class RecipeSeeder extends Seeder
{
    /** @var array<string, array<int, array{0: string, 1: float}>> */
    private array $recipes = [
        'd-chicken-burger' => [
            ['m-chicken', 0.2],
            ['m-bun', 1],
            ['m-tomato', 0.05],
            ['m-onion', 0.03],
        ],
        'd-beef-burger' => [
            ['m-beef', 0.2],
            ['m-bun', 1],
            ['m-mozzarella', 0.05],
            ['m-tomato', 0.05],
        ],
        'd-shawarma' => [
            ['m-chicken', 0.25],
            ['m-onion', 0.05],
            ['m-tomato', 0.05],
        ],
        'd-alfredo' => [
            ['m-milk', 0.2],
            ['m-mozzarella', 0.1],
            ['m-chicken', 0.1],
            ['m-flour', 0.05],
        ],
        'd-caesar' => [
            ['m-chicken', 0.15],
            ['m-mozzarella', 0.05],
            ['m-egg', 1],
            ['m-tomato', 0.05],
        ],
        'd-fries' => [
            ['m-potato', 0.3],
            ['m-oil', 0.05],
        ],
    ];

    public function run(): void
    {
        $owner = User::where('email', 'owner@waffer.test')->firstOrFail();

        foreach ($this->recipes as $menuItemId => $items) {
            $item = MenuItem::findOrFail($menuItemId);

            $recipe = Recipe::create([
                'menu_item_id' => $item->id,
                'version' => 1,
                'is_active' => true,
                'created_by' => $owner->id,
            ]);

            foreach ($items as [$ingredientId, $qty]) {
                $recipe->items()->create([
                    'ingredient_id' => $ingredientId,
                    'qty' => $qty,
                ]);
            }
        }
    }
}
