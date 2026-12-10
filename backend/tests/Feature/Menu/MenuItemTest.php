<?php

namespace Tests\Feature\Menu;

use App\Models\MenuItem;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MenuItemTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    private function owner(): User
    {
        return User::where('email', 'owner@waffer.test')->firstOrFail();
    }

    private function manager(): User
    {
        return User::where('email', 'manager@waffer.test')->firstOrFail();
    }

    private function keeper(): User
    {
        return User::where('email', 'keeper@waffer.test')->firstOrFail();
    }

    private function kitchen(): User
    {
        return User::where('email', 'kitchen@waffer.test')->firstOrFail();
    }

    public function test_seeded_menu_items_mirror_the_mock(): void
    {
        $response = $this->actingAs($this->owner())->getJson('/api/menu-items');

        $response->assertOk()->assertJsonCount(6, 'menu_items');
        $burger = collect($response->json('menu_items'))->firstWhere('id', 'd-chicken-burger');
        $this->assertSame('تشيكن برجر', $burger['name']);
        $this->assertSame(120, $burger['price']);
        $this->assertSame(1, $burger['active_recipe_version']);
    }

    public function test_kitchen_lists_menu_names_without_prices(): void
    {
        $response = $this->actingAs($this->kitchen())->getJson('/api/menu-items');

        $response->assertOk()->assertJsonCount(6, 'menu_items');
        $names = collect($response->json('menu_items'))->pluck('name')->all();
        $this->assertContains('تشيكن برجر', $names);
        foreach ($response->json('menu_items') as $item) {
            $this->assertArrayNotHasKey('price', $item);
        }
    }

    public function test_keeper_cannot_view_menu_items(): void
    {
        $this->actingAs($this->keeper())->getJson('/api/menu-items')->assertForbidden();
    }

    public function test_manager_creates_menu_item_and_id_is_generated(): void
    {
        $response = $this->actingAs($this->manager())->postJson('/api/menu-items', [
            'name' => 'برجر مشروم',
            'category' => 'برجر',
            'price' => 135,
        ]);

        $response->assertCreated()
            ->assertJsonPath('menu_item.name', 'برجر مشروم')
            ->assertJsonPath('menu_item.price', 135);
        $this->assertStringStartsWith('d-', $response->json('menu_item.id'));
        $this->assertNull($response->json('menu_item.active_recipe_version'));
    }

    public function test_keeper_cannot_create_menu_item(): void
    {
        $this->actingAs($this->keeper())->postJson('/api/menu-items', [
            'name' => 'طبق', 'category' => 'برجر', 'price' => 10,
        ])->assertForbidden();
    }

    public function test_update_price_and_delete_without_sales(): void
    {
        $this->actingAs($this->manager())->putJson('/api/menu-items/d-fries', ['price' => 50])
            ->assertOk()
            ->assertJsonPath('menu_item.price', 50);

        // Every seeded dish has sales, so delete a fresh dish instead.
        $fresh = $this->actingAs($this->manager())->postJson('/api/menu-items', [
            'id' => 'd-to-delete',
            'name' => 'طبق للحذف', 'category' => 'اختبار', 'price' => 10,
        ])->assertCreated()->json('menu_item');

        $this->actingAs($this->owner())->deleteJson("/api/menu-items/{$fresh['id']}")->assertNoContent();
        $this->assertNull(MenuItem::find('d-to-delete'));
    }

    public function test_delete_refused_when_item_has_sales(): void
    {
        $this->actingAs($this->owner())->deleteJson('/api/menu-items/d-chicken-burger')
            ->assertUnprocessable();
        $this->assertNotNull(MenuItem::find('d-chicken-burger'));
    }

    public function test_menu_list_inlines_dish_costs_for_owner(): void
    {
        $response = $this->actingAs($this->owner())->getJson('/api/menu-items?branch_id=br-tanta');

        $response->assertOk()->assertJsonCount(6, 'menu_items');
        $costs = $response->json('dish_costs');
        $this->assertCount(6, $costs);
        $this->assertSame(41.35, $costs['d-chicken-burger']['total_cost']);
        $this->assertTrue($costs['d-chicken-burger']['has_recipe']);
        $this->assertSame(78.65, $costs['d-chicken-burger']['margin']);
    }

    public function test_menu_list_inlines_dish_costs_for_manager(): void
    {
        $response = $this->actingAs($this->manager())->getJson('/api/menu-items?branch_id=br-tanta');

        $response->assertOk();
        $this->assertSame(41.35, $response->json('dish_costs')['d-chicken-burger']['total_cost']);
    }

    public function test_kitchen_menu_list_has_no_dish_costs(): void
    {
        $response = $this->actingAs($this->kitchen())->getJson('/api/menu-items');

        $response->assertOk()->assertJsonMissingPath('dish_costs');
    }

    public function test_manager_cannot_list_other_branch_dish_costs(): void
    {
        $this->actingAs($this->manager())->getJson('/api/menu-items?branch_id=br-mahalla')
            ->assertForbidden();
    }

    public function test_dish_cost_endpoint_returns_fefo_cost(): void
    {
        $response = $this->actingAs($this->manager())
            ->getJson('/api/menu-items/d-chicken-burger/dish-cost?branch_id=br-tanta');

        $response->assertOk()
            ->assertJsonPath('dish_cost.has_recipe', true)
            ->assertJsonPath('dish_cost.total_cost', 41.35)
            ->assertJsonPath('dish_cost.price', 120)
            ->assertJsonPath('dish_cost.margin', 78.65);
    }

    public function test_kitchen_cannot_see_dish_cost(): void
    {
        $this->actingAs($this->kitchen())
            ->getJson('/api/menu-items/d-chicken-burger/dish-cost?branch_id=br-tanta')
            ->assertForbidden();
    }

    public function test_recipe_versions_and_supersede(): void
    {
        $list = $this->actingAs($this->owner())->getJson('/api/menu-items/d-fries/recipes');
        $list->assertOk()->assertJsonCount(1, 'recipes');
        $this->assertTrue($list->json('recipes')[0]['is_active']);
        $potato = collect($list->json('recipes')[0]['items'])->firstWhere('ingredient_id', 'm-potato');
        $this->assertSame(0.3, $potato['qty']);

        $created = $this->actingAs($this->manager())->postJson('/api/menu-items/d-fries/recipes', [
            'items' => [
                ['ingredient_id' => 'm-potato', 'qty' => 0.5],
                ['ingredient_id' => 'm-oil', 'qty' => 0.05],
            ],
        ]);

        $created->assertCreated()->assertJsonPath('recipe.version', 2);

        $after = $this->actingAs($this->owner())->getJson('/api/menu-items/d-fries/recipes');
        $versions = collect($after->json('recipes'));
        $this->assertSame([2, 1], $versions->pluck('version')->all());
        $this->assertSame([true, false], $versions->pluck('is_active')->all());

        // The old version stays readable with its own items.
        $old = $versions->firstWhere('version', 1);
        $this->assertCount(2, $old['items']);
        $this->assertSame(0.3, $old['items'][0]['qty']);
    }

    public function test_recipe_rejects_duplicate_ingredient_and_bad_qty(): void
    {
        $this->actingAs($this->manager())->postJson('/api/menu-items/d-fries/recipes', [
            'items' => [
                ['ingredient_id' => 'm-potato', 'qty' => 0.3],
                ['ingredient_id' => 'm-potato', 'qty' => 0.2],
            ],
        ])->assertUnprocessable();

        $this->actingAs($this->manager())->postJson('/api/menu-items/d-fries/recipes', [
            'items' => [['ingredient_id' => 'm-potato', 'qty' => 0]],
        ])->assertUnprocessable();
    }
}
