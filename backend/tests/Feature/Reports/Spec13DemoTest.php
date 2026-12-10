<?php

namespace Tests\Feature\Reports;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Spec §13 demo scenario, walked end to end through the API:
 *  - seeded Tanta chicken stock: 30 kg
 *  - receive a 100 kg chicken PO → 130 kg
 *  - sell 500 chicken burgers (0.2 kg each = 100 kg theoretical)
 *  - spoil 7 kg (1,260 EGP — over the 500 auto-approve limit, so it
 *    needs manager approval) → book stock 123 kg
 *  - count chicken at 18 kg and approve → actual stock 18 kg
 *  - variance: theoretical 30 + 100 − 100 − 7 = 23, actual 18,
 *    variance −5 kg (flagged: 21.7% > 3%).
 */
class Spec13DemoTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    private function manager(): User
    {
        return User::where('email', 'manager@waffer.test')->firstOrFail();
    }

    private function keeper(): User
    {
        return User::where('email', 'keeper@waffer.test')->firstOrFail();
    }

    private function owner(): User
    {
        return User::where('email', 'owner@waffer.test')->firstOrFail();
    }

    public function test_spec_13_demo_scenario_reproduces(): void
    {
        $today = now()->toDateString();

        // 1) 100 kg chicken PO, sent and received.
        $po = $this->actingAs($this->manager())->postJson('/api/purchase-orders', [
            'supplier_id' => 's-nile',
            'branch_id' => 'br-tanta',
            'items' => [['ingredient_id' => 'm-chicken', 'qty' => 100, 'unit_cost' => 180]],
        ])->assertCreated()->json('purchase_order');

        $this->actingAs($this->manager())
            ->postJson("/api/purchase-orders/{$po['id']}/send")
            ->assertOk();

        $this->actingAs($this->keeper())->postJson('/api/receipts', [
            'purchase_order_id' => $po['id'],
            'supplier_id' => 's-nile',
            'branch_id' => 'br-tanta',
            'items' => [[
                'ingredient_id' => 'm-chicken', 'qty' => 100, 'unit_cost' => 180,
                'expiry_date' => now()->addDays(30)->toDateString(),
            ]],
        ])->assertCreated();

        $stock = $this->actingAs($this->manager())
            ->getJson('/api/inventory?branch_id=br-tanta')
            ->json('inventory.materials');
        $chicken = collect($stock)->firstWhere('id', 'm-chicken');
        $this->assertEquals(130, $chicken['stock']);

        // 2) Sell 500 chicken burgers.
        $sale = $this->actingAs($this->manager())->postJson('/api/sales', [
            'branch_id' => 'br-tanta',
            'menu_item_id' => 'd-chicken-burger',
            'qty' => 500,
            'sold_on' => $today,
        ])->assertCreated()->json('sale');

        $this->assertEquals(60000, $sale['total_price']);
        $this->assertEquals(20675, $sale['total_cost']);

        // 3) Spoil 7 kg: 1,260 EGP > 500, so it stays pending until
        // the manager approves it.
        $waste = $this->actingAs($this->keeper())->postJson('/api/waste', [
            'branch_id' => 'br-tanta',
            'ingredient_id' => 'm-chicken',
            'reason_id' => 'expired',
            'qty' => 7,
        ])->assertCreated()->json('waste');

        $this->assertSame('pending', $waste['status']);
        $this->assertEquals(1260, $waste['gross_value']);

        $this->actingAs($this->manager())
            ->postJson("/api/waste/{$waste['id']}/approve", ['notes' => 'تمت المراجعة، الهدر حقيقي.'])
            ->assertOk()
            ->assertJsonPath('waste.status', 'approved');

        // 4) Count chicken at 18 kg and approve.
        $count = $this->actingAs($this->keeper())->postJson('/api/stock-counts', [
            'branch_id' => 'br-tanta',
            'items' => [['ingredient_id' => 'm-chicken', 'counted_qty' => 18]],
        ])->assertCreated()->json('stock_count');

        $this->actingAs($this->keeper())
            ->postJson("/api/stock-counts/{$count['id']}/submit")
            ->assertOk();

        $this->actingAs($this->manager())
            ->postJson("/api/stock-counts/{$count['id']}/approve")
            ->assertOk();

        $stock = $this->actingAs($this->manager())
            ->getJson('/api/inventory?branch_id=br-tanta')
            ->json('inventory.materials');
        $chicken = collect($stock)->firstWhere('id', 'm-chicken');
        $this->assertEquals(18, $chicken['stock']);

        // 5) The variance report: −5 kg.
        $variance = $this->actingAs($this->owner())
            ->getJson("/api/reports/variance?branch_id=br-tanta&from={$today}&to={$today}")
            ->assertOk()
            ->json('report.rows');
        $row = collect($variance)->firstWhere('ingredient_id', 'm-chicken');

        $this->assertEquals(30, $row['opening_stock']);
        $this->assertEquals(100, $row['receipts']);
        $this->assertEquals(100, $row['theoretical_consumption']);
        $this->assertEquals(7, $row['waste']);
        $this->assertEquals(23, $row['theoretical_stock']);
        $this->assertEquals(18, $row['actual_stock']);
        $this->assertEquals(-5, $row['variance']);
        $this->assertSame('نعم', $row['exceeds_tolerance']);

        // 6) Dish cost still comes from the FEFO batch (180 EGP/kg).
        $dishCost = $this->actingAs($this->manager())
            ->getJson('/api/menu-items/d-chicken-burger/dish-cost?branch_id=br-tanta')
            ->assertOk()
            ->json('dish_cost');
        $this->assertEquals(41.35, $dishCost['total_cost']);

        // 7) Branches report for today: the 500 burgers alone.
        $branches = $this->actingAs($this->owner())
            ->getJson("/api/reports/branches?from={$today}&to={$today}")
            ->assertOk()
            ->json('report.rows');
        $tanta = collect($branches)->firstWhere('branch_id', 'br-tanta');
        $this->assertEquals(60000, $tanta['sales_revenue']);
        $this->assertEquals(20675, $tanta['sales_cost']);
        $this->assertEquals(39325, $tanta['sales_margin']);
    }
}
