<?php

namespace Tests\Unit;

use App\Models\MenuItem;
use App\Services\RecipeService;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DishCostTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_chicken_burger_cost_from_fefo_recipe(): void
    {
        // 0.2 kg chicken @180 (FEFO takes b-01) + 1 bun @4 + 0.05 tomato
        // @18 + 0.03 onion @15 = 36 + 4 + 0.9 + 0.45 = 41.35.
        $item = MenuItem::findOrFail('d-chicken-burger');
        $cost = app(RecipeService::class)->dishCost($item, 'br-tanta');

        $this->assertTrue($cost['has_recipe']);
        $this->assertSame(1, $cost['version']);
        $this->assertSame(41.35, $cost['total_cost']);
        $this->assertSame(120.0, $cost['price']);
        $this->assertSame(78.65, $cost['margin']);
        $this->assertSame([
            ['ingredient_id' => 'm-chicken', 'qty' => 0.2, 'unit_cost' => 180.0],
            ['ingredient_id' => 'm-bun', 'qty' => 1.0, 'unit_cost' => 4.0],
            ['ingredient_id' => 'm-tomato', 'qty' => 0.05, 'unit_cost' => 18.0],
            ['ingredient_id' => 'm-onion', 'qty' => 0.03, 'unit_cost' => 15.0],
        ], array_map(
            fn ($line) => ['ingredient_id' => $line['ingredient_id'], 'qty' => $line['qty'], 'unit_cost' => $line['unit_cost']],
            $cost['lines'],
        ));
    }

    public function test_dish_cost_falls_back_to_default_cost_without_stock(): void
    {
        // Mahalla holds no egg at all — caesar still prices, from the
        // ingredient's default cost, and the line says so.
        $item = MenuItem::findOrFail('d-caesar');
        $cost = app(RecipeService::class)->dishCost($item, 'br-mahalla');

        $this->assertTrue($cost['has_recipe']);
        $egg = collect($cost['lines'])->firstWhere('ingredient_id', 'm-egg');
        $this->assertSame('default', $egg['source']);
        $this->assertSame(5.0, $egg['unit_cost']);
    }

    public function test_dish_without_recipe_has_no_cost(): void
    {
        $item = MenuItem::create([
            'id' => 'd-test', 'name' => 'طبق تجريبي', 'category' => 'اختبار', 'price' => 50,
        ]);

        $cost = app(RecipeService::class)->dishCost($item, 'br-tanta');

        $this->assertFalse($cost['has_recipe']);
        $this->assertNull($cost['total_cost']);
        $this->assertNull($cost['margin']);
        $this->assertSame([], $cost['lines']);
    }

    public function test_new_recipe_version_supersedes_the_old_cost(): void
    {
        $item = MenuItem::findOrFail('d-fries');
        $service = app(RecipeService::class);

        // Fries v1: 0.3 potato @12 + 0.05 oil @85 = 3.6 + 4.25 = 7.85.
        $this->assertSame(7.85, $service->dishCost($item, 'br-tanta')['total_cost']);

        $manager = \App\Models\User::where('email', 'manager@waffer.test')->firstOrFail();
        $v2 = $service->createVersion($item, [
            ['ingredient_id' => 'm-potato', 'qty' => 0.5],
            ['ingredient_id' => 'm-oil', 'qty' => 0.05],
        ], $manager);

        $this->assertSame(2, $v2->version);
        $this->assertTrue($v2->is_active);
        // v2: 0.5 x 12 + 0.05 x 85 = 6 + 4.25 = 10.25.
        $this->assertSame(10.25, $service->dishCost($item->fresh(), 'br-tanta')['total_cost']);
        $this->assertFalse($item->recipes()->where('version', 1)->first()->is_active);
    }
}
