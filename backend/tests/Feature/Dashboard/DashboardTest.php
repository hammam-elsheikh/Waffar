<?php

namespace Tests\Feature\Dashboard;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * The role dashboards, served by GET /api/dashboard from the real
 * tables. Seed numbers mirror the frontend mock (14,090 EGP waste,
 * 29,692 EGP inventory), so the totals match what the mock pages showed.
 */
class DashboardTest extends TestCase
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

    private function admin(): User
    {
        return User::where('email', 'admin@waffer.test')->firstOrFail();
    }

    public function test_owner_dashboard_all_branches(): void
    {
        $response = $this->actingAs($this->owner())->getJson('/api/dashboard');

        $response->assertOk()
            ->assertJsonPath('dashboard.role', 'owner')
            ->assertJsonPath('dashboard.branch_id', null)
            ->assertJsonPath('dashboard.branch_name', 'كل الفروع')
            ->assertJsonPath('dashboard.show_money', true)
            ->assertJsonPath('dashboard.inventory_value', 29692)
            ->assertJsonPath('dashboard.waste_cost', 14090)
            ->assertJsonPath('dashboard.waste_records', 19)
            ->assertJsonPath('dashboard.pending_reviews', 1)
            ->assertJsonPath('dashboard.pending_counts', 2);

        $byReason = collect($response->json('dashboard.waste_by_reason'));
        $this->assertSame('expired', $byReason->first()['reason_id']);
        $this->assertSame(7140, $byReason->first()['cost']);
        $this->assertSame(51, $byReason->first()['pct']);

        $comparison = collect($response->json('dashboard.branch_comparison'));
        $this->assertCount(2, $comparison);
        $tanta = $comparison->firstWhere('branch_id', 'br-tanta');
        $this->assertSame(18610, $tanta['inventory_value']);
        $this->assertSame(12200, $tanta['waste_cost']);
        $this->assertSame(16, $tanta['waste_records']);
        $this->assertSame(3, $tanta['low_stock']);
        $this->assertSame(6, $tanta['expiring']);
        $mahalla = $comparison->firstWhere('branch_id', 'br-mahalla');
        $this->assertSame(11082, $mahalla['inventory_value']);
        $this->assertSame(1890, $mahalla['waste_cost']);
        $this->assertSame(3, $mahalla['waste_records']);
        $this->assertSame(5, $mahalla['low_stock']);
        $this->assertSame(3, $mahalla['expiring']);

        $topWasted = collect($response->json('dashboard.top_wasted'));
        $this->assertSame('m-chicken', $topWasted->first()['material']['id']);
        $this->assertSame(3060, $topWasted->first()['cost']);

        $insights = collect($response->json('dashboard.insights'));
        $this->assertNotEmpty($insights);
        $this->assertContains('insight-top-waste-reason', $insights->pluck('id')->all());
        $this->assertContains('insight-expiring-critical', $insights->pluck('id')->all());
        $this->assertContains('insight-top-waste-branch', $insights->pluck('id')->all());
        $this->assertStringContainsString('انتهاء الصلاحية', $insights->firstWhere('id', 'insight-top-waste-reason')['title']);
    }

    public function test_owner_dashboard_single_branch(): void
    {
        $response = $this->actingAs($this->owner())->getJson('/api/dashboard?branch_id=br-mahalla');

        $response->assertOk()
            ->assertJsonPath('dashboard.branch_id', 'br-mahalla')
            ->assertJsonPath('dashboard.inventory_value', 11082)
            ->assertJsonPath('dashboard.waste_cost', 1890)
            ->assertJsonPath('dashboard.waste_records', 3);
    }

    public function test_manager_dashboard_tanta(): void
    {
        $response = $this->actingAs($this->manager())->getJson('/api/dashboard?branch_id=br-tanta');

        $response->assertOk()
            ->assertJsonPath('dashboard.role', 'branch_manager')
            ->assertJsonPath('dashboard.inventory_value', 18610)
            ->assertJsonPath('dashboard.waste_cost', 12200)
            ->assertJsonPath('dashboard.pending_counts', 1);

        $dash = $response->json('dashboard');
        $this->assertCount(9, $dash['expiring']);
        $this->assertCount(3, $dash['low_stock']);
        $this->assertCount(5, $dash['recent_waste']);

        // Pending receipts are sent + partially received only — the draft
        // PO-1038 is not expected anywhere.
        $receipts = collect($dash['pending_receipts']);
        $this->assertSame(['PO-1040', 'PO-1041'], $receipts->pluck('number')->sort()->values()->all());

        $counts = collect($dash['counts_to_approve']);
        $this->assertCount(1, $counts);
        $this->assertSame('SC-88', $counts->first()['number']);
        $this->assertSame(5, $counts->first()['items_count']);
        $this->assertSame(-3.2, $counts->first()['total_diff_kg']);
    }

    public function test_manager_cannot_read_other_branch_dashboard(): void
    {
        $response = $this->actingAs($this->manager())->getJson('/api/dashboard?branch_id=br-mahalla');

        $response->assertForbidden();
    }

    public function test_keeper_dashboard_tanta(): void
    {
        $response = $this->actingAs($this->keeper())->getJson('/api/dashboard');

        $response->assertOk()
            ->assertJsonPath('dashboard.role', 'store_keeper')
            ->assertJsonPath('dashboard.branch_id', 'br-tanta')
            ->assertJsonPath('dashboard.inventory_value', 18610)
            ->assertJsonPath('dashboard.materials_count', 12)
            ->assertJsonPath('dashboard.batches_count', 13);

        $dash = $response->json('dashboard');
        $this->assertCount(2, $dash['pending_receipts']);
        $this->assertCount(3, $dash['low_stock']);
        $this->assertCount(9, $dash['expiring']);
    }

    public function test_kitchen_dashboard_has_no_money_fields(): void
    {
        $response = $this->actingAs($this->kitchen())->getJson('/api/dashboard');

        $response->assertOk()
            ->assertJsonPath('dashboard.role', 'kitchen_staff')
            ->assertJsonPath('dashboard.show_money', false);

        $dash = $response->json('dashboard');
        $this->assertArrayNotHasKey('inventory_value', $dash);
        $this->assertArrayNotHasKey('waste_cost', $dash);
        $this->assertArrayNotHasKey('waste_by_reason', $dash);
        $this->assertArrayNotHasKey('top_wasted', $dash);
        $this->assertArrayNotHasKey('branch_comparison', $dash);
        $this->assertArrayNotHasKey('insights', $dash);

        // Today's waste is w-11 only (logged 5 hours ago); no money keys.
        $this->assertCount(1, $dash['today_waste']);
        $this->assertSame('w-11', $dash['today_waste'][0]['id']);
        $this->assertArrayNotHasKey('unit_cost', $dash['today_waste'][0]);
        $this->assertArrayNotHasKey('gross_value', $dash['today_waste'][0]);

        // Menu names only — never prices.
        $this->assertCount(6, $dash['menu_items']);
        $this->assertArrayNotHasKey('price', $dash['menu_items'][0]);

        $this->assertCount(6, $dash['expiring_soon']);
    }

    public function test_admin_gets_owner_shaped_dashboard(): void
    {
        $response = $this->actingAs($this->admin())->getJson('/api/dashboard');

        $response->assertOk()
            ->assertJsonPath('dashboard.role', 'admin')
            ->assertJsonPath('dashboard.inventory_value', 29692);
        $this->assertNotEmpty($response->json('dashboard.branch_comparison'));
        $this->assertNotEmpty($response->json('dashboard.insights'));
    }

    public function test_dish_waste_counts_as_one_event_on_dashboards(): void
    {
        // 20 chicken burgers = 827 EGP, pending, stored as 4 recipe lines.
        $this->actingAs($this->keeper())->postJson('/api/waste', [
            'branch_id' => 'br-tanta',
            'type' => 'dish',
            'menu_item_id' => 'd-chicken-burger',
            'reason_id' => 'damaged',
            'qty' => 20,
        ])->assertCreated();

        $dash = $this->actingAs($this->manager())
            ->getJson('/api/dashboard?branch_id=br-tanta')
            ->assertOk()->json('dashboard');

        // Seeded pending (1) + this dish event (1) — not 1 + 4 lines.
        $this->assertSame(2, $dash['pending_reviews']);
        $this->assertCount(2, $dash['pending_reviews_list']);

        $dish = collect($dash['pending_reviews_list'])->firstWhere('menu_item_id', 'd-chicken-burger');
        $this->assertNotNull($dish);
        $this->assertSame('تشيكن برجر', $dish['ingredient_name']);
        $this->assertSame('طبق', $dish['base_unit']);
        $this->assertSame(20.0, (float) $dish['qty']);
        $this->assertSame(827.0, (float) $dish['gross_value']);
        $this->assertSame(4, $dish['lines_count']);

        // Recent waste is five EVENTS: the dish appears once, first.
        $this->assertCount(5, $dash['recent_waste']);
        $this->assertSame('d-chicken-burger', $dash['recent_waste'][0]['menu_item_id']);
        $this->assertSame(
            1,
            collect($dash['recent_waste'])->where('group_id', $dish['group_id'])->count(),
        );
    }

    public function test_kitchen_today_waste_groups_dish_lines_without_money(): void
    {
        $this->actingAs($this->kitchen())->postJson('/api/waste', [
            'branch_id' => 'br-tanta',
            'type' => 'dish',
            'menu_item_id' => 'd-chicken-burger',
            'reason_id' => 'damaged',
            'qty' => 2,
        ])->assertCreated();

        $dash = $this->actingAs($this->kitchen())
            ->getJson('/api/dashboard')->assertOk()->json('dashboard');

        // Seeded w-11 today + one grouped dish event (not 4 lines).
        $this->assertCount(2, $dash['today_waste']);
        $dish = collect($dash['today_waste'])->firstWhere('menu_item_id', 'd-chicken-burger');
        $this->assertNotNull($dish);
        $this->assertSame('تشيكن برجر', $dish['material']['name']);
        $this->assertSame('طبق', $dish['material']['base_unit']);
        $this->assertSame(2.0, (float) $dish['qty']);
        $this->assertSame(4, $dish['lines_count']);
        $this->assertArrayNotHasKey('unit_cost', $dish);
        $this->assertArrayNotHasKey('gross_value', $dish);
    }

    public function test_dashboard_requires_auth(): void
    {
        $this->getJson('/api/dashboard')->assertUnauthorized();
    }
}
