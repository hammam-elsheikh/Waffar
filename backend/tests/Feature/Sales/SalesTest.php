<?php

namespace Tests\Feature\Sales;

use App\Models\SalesRecord;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SalesTest extends TestCase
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

    public function test_seeded_sales_exist_for_both_branches(): void
    {
        $response = $this->actingAs($this->owner())->getJson('/api/sales');

        $response->assertOk();
        // 5 days x 6 items x 2 branches = 60 seeded records.
        $this->assertSame(60, $response->json('records_count'));
        $this->assertGreaterThan(0, $response->json('total_revenue'));
        $this->assertGreaterThan(0, $response->json('total_cost'));
    }

    public function test_manager_records_sale_with_price_and_cost_snapshot(): void
    {
        $response = $this->actingAs($this->manager())->postJson('/api/sales', [
            'branch_id' => 'br-tanta',
            'menu_item_id' => 'd-chicken-burger',
            'qty' => 10,
            'sold_on' => now()->toDateString(),
        ]);

        $response->assertCreated()
            ->assertJsonPath('sale.menu_item_id', 'd-chicken-burger')
            ->assertJsonPath('sale.qty', 10)
            ->assertJsonPath('sale.unit_price', 120)
            ->assertJsonPath('sale.unit_cost', 41.35)
            ->assertJsonPath('sale.total_price', 1200)
            ->assertJsonPath('sale.total_cost', 413.5)
            ->assertJsonPath('sale.recipe_version', 1);
    }

    public function test_sale_does_not_deduct_stock(): void
    {
        $before = (float) \App\Models\InventoryBatch::where('ingredient_id', 'm-chicken')
            ->where('branch_id', 'br-tanta')->sum('qty_remaining');

        $this->actingAs($this->manager())->postJson('/api/sales', [
            'branch_id' => 'br-tanta',
            'menu_item_id' => 'd-chicken-burger',
            'qty' => 500,
            'sold_on' => now()->toDateString(),
        ])->assertCreated();

        $after = (float) \App\Models\InventoryBatch::where('ingredient_id', 'm-chicken')
            ->where('branch_id', 'br-tanta')->sum('qty_remaining');

        $this->assertSame($before, $after);
    }

    public function test_duplicate_sale_is_rejected(): void
    {
        $payload = [
            'branch_id' => 'br-tanta',
            'menu_item_id' => 'd-fries',
            'qty' => 5,
            'sold_on' => now()->toDateString(),
        ];

        $this->actingAs($this->manager())->postJson('/api/sales', $payload)->assertCreated();
        $this->actingAs($this->manager())->postJson('/api/sales', $payload)->assertUnprocessable();
        $this->assertSame(1, SalesRecord::where('menu_item_id', 'd-fries')->whereDate('sold_on', now()->toDateString())->count());
    }

    public function test_sale_without_active_recipe_is_rejected(): void
    {
        $this->actingAs($this->manager())->postJson('/api/menu-items', [
            'id' => 'd-no-recipe',
            'name' => 'طبق بلا وصفة', 'category' => 'اختبار', 'price' => 10,
        ])->assertCreated();

        $item = \App\Models\MenuItem::where('name', 'طبق بلا وصفة')->firstOrFail();

        $this->actingAs($this->manager())->postJson('/api/sales', [
            'branch_id' => 'br-tanta',
            'menu_item_id' => $item->id,
            'qty' => 1,
            'sold_on' => now()->toDateString(),
        ])->assertUnprocessable();
    }

    public function test_only_manager_records_sales_owner_only_reads(): void
    {
        $payload = [
            'branch_id' => 'br-tanta',
            'menu_item_id' => 'd-fries',
            'qty' => 3,
            'sold_on' => now()->toDateString(),
        ];

        $this->actingAs($this->keeper())->postJson('/api/sales', $payload)->assertForbidden();
        $this->actingAs($this->kitchen())->postJson('/api/sales', $payload)->assertForbidden();
        $this->actingAs($this->owner())->postJson('/api/sales', $payload)->assertForbidden();

        $this->actingAs($this->owner())->getJson('/api/sales?branch_id=br-tanta')->assertOk();
        $this->actingAs($this->keeper())->getJson('/api/sales?branch_id=br-tanta')->assertForbidden();
        $this->actingAs($this->kitchen())->getJson('/api/sales?branch_id=br-tanta')->assertForbidden();
    }

    public function test_cross_branch_sale_is_forbidden(): void
    {
        $this->actingAs($this->manager())->postJson('/api/sales', [
            'branch_id' => 'br-mahalla',
            'menu_item_id' => 'd-fries',
            'qty' => 3,
            'sold_on' => now()->toDateString(),
        ])->assertForbidden();
    }

    public function test_sales_list_filters_by_item_and_date(): void
    {
        $response = $this->actingAs($this->owner())->getJson(
            '/api/sales?branch_id=br-tanta&menu_item_id=d-fries&from='.now()->subDays(5)->toDateString().'&to='.now()->toDateString(),
        );

        $response->assertOk()->assertJsonPath('records_count', 5);
        $this->assertSame(5, count($response->json('sales')));
    }
}
