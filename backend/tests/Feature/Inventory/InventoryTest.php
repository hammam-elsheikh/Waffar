<?php

namespace Tests\Feature\Inventory;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class InventoryTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    private function keeper(): User
    {
        return User::where('email', 'keeper@waffer.test')->firstOrFail();
    }

    private function kitchen(): User
    {
        return User::where('email', 'kitchen@waffer.test')->firstOrFail();
    }

    private function owner(): User
    {
        return User::where('email', 'owner@waffer.test')->firstOrFail();
    }

    public function test_inventory_summary_matches_the_mock_totals_for_all_branches(): void
    {
        $response = $this->actingAs($this->owner())->getJson('/api/inventory?branch_id=all');

        $response->assertOk()
            ->assertJsonPath('inventory.materials_count', 12)
            ->assertJsonPath('inventory.batches_count', 21)
            ->assertJsonPath('inventory.total_value', 29692)
            ->assertJsonPath('inventory.below_par_count', 1)
            ->assertJsonPath('inventory.expiring_soon_count', 8)
            ->assertJsonPath('inventory.show_money', true)
            ->assertJsonPath('inventory.show_branch_names', true);
    }

    public function test_inventory_summary_for_tanta_matches_the_mock_totals(): void
    {
        $response = $this->actingAs($this->keeper())->getJson('/api/inventory?branch_id=br-tanta');

        $response->assertOk()
            ->assertJsonPath('inventory.branch_name', 'فرع طنطا')
            ->assertJsonPath('inventory.materials_count', 12)
            ->assertJsonPath('inventory.batches_count', 13)
            ->assertJsonPath('inventory.total_value', 18610)
            ->assertJsonPath('inventory.below_par_count', 3)
            ->assertJsonPath('inventory.expiring_soon_count', 8)
            ->assertJsonPath('inventory.show_branch_names', false);
    }

    public function test_inventory_summary_for_mahalla(): void
    {
        $response = $this->actingAs($this->owner())->getJson('/api/inventory?branch_id=br-mahalla');

        $response->assertOk()
            ->assertJsonPath('inventory.materials_count', 8)
            ->assertJsonPath('inventory.batches_count', 8)
            ->assertJsonPath('inventory.total_value', 11082)
            ->assertJsonPath('inventory.below_par_count', 5)
            ->assertJsonPath('inventory.expiring_soon_count', 5);
    }

    public function test_batches_are_in_fefo_order_inside_each_material(): void
    {
        $response = $this->actingAs($this->keeper())->getJson('/api/inventory?branch_id=br-tanta');

        $chicken = collect($response->json('inventory.materials'))->firstWhere('id', 'm-chicken');

        $this->assertSame(['b-01', 'b-02'], array_column($chicken['batches'], 'id'));
        $this->assertSame(30, $chicken['stock']);
        $this->assertSame(5310, $chicken['value']);
        $this->assertSame('critical', $chicken['batches'][0]['status']);
        $this->assertSame(2, $chicken['batches'][0]['days_left']);
    }

    public function test_branch_scoped_user_defaults_to_their_own_branch(): void
    {
        $response = $this->actingAs($this->keeper())->getJson('/api/inventory');

        $response->assertOk()
            ->assertJsonPath('inventory.branch_id', 'br-tanta')
            ->assertJsonPath('inventory.total_value', 18610);
    }

    public function test_cross_branch_access_returns_403(): void
    {
        $this->actingAs($this->keeper())->getJson('/api/inventory?branch_id=br-mahalla')
            ->assertForbidden();
    }

    public function test_branch_scoped_user_cannot_request_all_branches(): void
    {
        $this->actingAs($this->keeper())->getJson('/api/inventory?branch_id=all')
            ->assertForbidden();

        $this->actingAs($this->owner())->getJson('/api/inventory?branch_id=all')
            ->assertOk();
    }

    public function test_kitchen_gets_no_prices_or_money_totals_anywhere(): void
    {
        $response = $this->actingAs($this->kitchen())->getJson('/api/inventory?branch_id=br-tanta');

        $response->assertOk()
            ->assertJsonPath('inventory.show_money', false)
            ->assertJsonPath('inventory.total_value', null);

        $body = $response->json('inventory');
        $this->assertStringNotContainsString('unit_cost', json_encode($body));
        $this->assertStringNotContainsString('"value"', json_encode($body));

        $chicken = collect($body['materials'])->firstWhere('id', 'm-chicken');
        $this->assertArrayNotHasKey('unit_cost', $chicken);
        $this->assertArrayNotHasKey('value', $chicken);
        $this->assertArrayNotHasKey('unit_cost', $chicken['batches'][0]);
        $this->assertSame(30, $chicken['stock']);
    }

    public function test_inventory_requires_authentication(): void
    {
        $this->getJson('/api/inventory')->assertUnauthorized();
    }

    public function test_batches_endpoint_lists_batches_in_fefo_order(): void
    {
        $response = $this->actingAs($this->keeper())->getJson('/api/inventory/batches?branch_id=br-tanta');

        $response->assertOk();
        $ids = array_column($response->json('batches'), 'id');
        $this->assertSame('b-01', $ids[0]);
        $this->assertCount(13, $ids);
    }

    public function test_batches_endpoint_for_kitchen_has_no_unit_cost(): void
    {
        $response = $this->actingAs($this->kitchen())->getJson('/api/inventory/batches?branch_id=br-tanta');

        $response->assertOk();
        $this->assertStringNotContainsString('unit_cost', json_encode($response->json('batches')));
    }

    public function test_expiring_endpoint_lists_soon_expiring_batches(): void
    {
        $response = $this->actingAs($this->keeper())->getJson('/api/inventory/expiring?branch_id=br-tanta');

        $response->assertOk();
        $ids = array_column($response->json('batches'), 'id');
        // 9 Tanta batches expire within 14 days; b-06 (18d) is not among them.
        $this->assertCount(9, $ids);
        $this->assertContains('b-01', $ids);
        $this->assertNotContains('b-06', $ids);
        $this->assertSame('b-01', $ids[0]);
    }

    public function test_movements_endpoint_lists_the_opening_balance_movements(): void
    {
        $response = $this->actingAs($this->keeper())->getJson('/api/inventory/movements?branch_id=br-tanta');

        $response->assertOk();
        $movements = $response->json('movements');
        $this->assertCount(13, $movements);
        $this->assertSame('receipt', $movements[0]['type']);
        $this->assertSame('opening-balance', $movements[0]['reference_type']);
    }

    public function test_movements_endpoint_for_kitchen_has_no_unit_cost(): void
    {
        $response = $this->actingAs($this->kitchen())->getJson('/api/inventory/movements?branch_id=br-tanta');

        $response->assertOk();
        $this->assertStringNotContainsString('unit_cost', json_encode($response->json('movements')));
    }
}
