<?php

namespace Database\Seeders;

use App\Models\MenuItem;
use App\Models\SalesRecord;
use App\Models\User;
use App\Services\RecipeService;
use Carbon\Carbon;
use Illuminate\Database\Seeder;

/**
 * A few days of plausible sales across both branches, dates relative to
 * "now" like the other seeders. Each sale snapshots the menu price and
 * the dish cost of the active recipe at seed time (FEFO cost in that
 * branch). Sales do NOT deduct stock — the variance report compares
 * theoretical consumption (sales x recipes) against actual stock.
 */
class SalesRecordSeeder extends Seeder
{
    /** Base daily quantities per branch: [menu_item_id => qty]. */
    private array $daily = [
        'br-tanta' => [
            'd-chicken-burger' => 38,
            'd-beef-burger' => 18,
            'd-shawarma' => 24,
            'd-alfredo' => 12,
            'd-caesar' => 9,
            'd-fries' => 28,
        ],
        'br-mahalla' => [
            'd-chicken-burger' => 22,
            'd-beef-burger' => 10,
            'd-shawarma' => 14,
            'd-alfredo' => 7,
            'd-caesar' => 5,
            'd-fries' => 16,
        ],
    ];

    public function run(): void
    {
        $manager = User::where('email', 'manager@waffer.test')->firstOrFail();
        $recipes = app(RecipeService::class);

        for ($day = 5; $day >= 1; $day--) {
            $soldOn = Carbon::today()->subDays($day)->toDateString();

            foreach ($this->daily as $branchId => $items) {
                foreach ($items as $menuItemId => $baseQty) {
                    $item = MenuItem::findOrFail($menuItemId);
                    $qty = $baseQty + ($day % 3);
                    $unitCost = $recipes->dishUnitCost($item, $branchId);

                    SalesRecord::create([
                        'branch_id' => $branchId,
                        'menu_item_id' => $item->id,
                        'recipe_id' => $recipes->activeRecipe($item)->id,
                        'qty' => $qty,
                        'unit_price' => (float) $item->price,
                        'unit_cost' => $unitCost,
                        'total_price' => round($qty * (float) $item->price, 2),
                        'total_cost' => round($qty * $unitCost, 2),
                        'sold_on' => $soldOn,
                        'recorded_by' => $manager->id,
                    ]);
                }
            }
        }
    }
}
