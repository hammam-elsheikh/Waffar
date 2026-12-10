<?php

namespace Tests\Feature\Reports;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ReportTest extends TestCase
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

    public function test_inventory_report_matches_the_inventory_page(): void
    {
        $response = $this->actingAs($this->owner())
            ->getJson('/api/reports/inventory?branch_id=br-tanta');

        $response->assertOk()
            ->assertJsonPath('report.totals.materials_count', 12)
            ->assertJsonPath('report.totals.batches_count', 13)
            ->assertJsonPath('report.totals.total_value', 18610);
    }

    public function test_waste_report_totals_match_the_mock(): void
    {
        $response = $this->actingAs($this->manager())
            ->getJson('/api/reports/waste?branch_id=br-tanta&from='.now()->subDays(30)->toDateString().'&to='.now()->toDateString());

        $response->assertOk()
            ->assertJsonPath('report.totals.records_count', 15)
            ->assertJsonPath('report.totals.total_value', 10600);

        $expired = collect($response->json('report.rows'))
            ->where('section', 'حسب السبب')
            ->firstWhere('name', 'انتهاء الصلاحية');
        $this->assertSame(6, $expired['records']);
    }

    public function test_expiry_report_lists_batches_within_the_window(): void
    {
        $response = $this->actingAs($this->keeper())
            ->getJson('/api/reports/expiry?branch_id=br-tanta&days=14');

        $response->assertOk();
        $rows = $response->json('report.rows');
        $this->assertNotEmpty($rows);
        $this->assertSame('b-01', $rows[0]['batch_id']);
        $this->assertLessThanOrEqual(14, $rows[0]['days_left']);
    }

    public function test_variance_report_on_a_quiet_day_is_zero(): void
    {
        // No sales, waste, receipts or counts happen today in the seeds,
        // so theoretical stock equals actual stock everywhere today.
        $today = now()->toDateString();
        $response = $this->actingAs($this->owner())
            ->getJson("/api/reports/variance?branch_id=br-tanta&from={$today}&to={$today}");

        $response->assertOk()->assertJsonPath('report.totals.flagged_count', 0);

        $chicken = collect($response->json('report.rows'))->firstWhere('ingredient_id', 'm-chicken');
        // assertEquals, not assertSame: JSON drops ".0" on whole numbers.
        $this->assertEquals(30, $chicken['opening_stock']);
        $this->assertEquals(30, $chicken['theoretical_stock']);
        $this->assertEquals(30, $chicken['actual_stock']);
        $this->assertEquals(0, $chicken['variance']);
    }

    public function test_dish_cost_report_lists_all_items_with_margins(): void
    {
        $response = $this->actingAs($this->manager())
            ->getJson('/api/reports/dish-cost?branch_id=br-tanta');

        $response->assertOk()->assertJsonPath('report.totals.items_count', 6);

        $burger = collect($response->json('report.rows'))->firstWhere('menu_item_id', 'd-chicken-burger');
        $this->assertEquals(41.35, $burger['total_cost']);
        $this->assertEquals(120, $burger['price']);
        $this->assertEquals(78.65, $burger['margin']);
    }

    public function test_suppliers_report_totals(): void
    {
        $response = $this->actingAs($this->keeper())
            ->getJson('/api/reports/suppliers?branch_id=br-tanta');

        $response->assertOk();
        $nile = collect($response->json('report.rows'))->firstWhere('supplier_name', 'شركة النيل للتوريدات');
        $this->assertNotNull($nile);
        $this->assertSame(1, $nile['orders_count']);
    }

    public function test_branches_report_compares_both_branches(): void
    {
        $response = $this->actingAs($this->owner())->getJson('/api/reports/branches');

        $response->assertOk();
        $rows = collect($response->json('report.rows'));
        $this->assertSame(['فرع المحلة الكبرى', 'فرع طنطا'], $rows->pluck('branch_name')->sort()->values()->all());
        $tanta = $rows->firstWhere('branch_id', 'br-tanta');
        $this->assertEquals(18610, $tanta['inventory_value']);
        $this->assertGreaterThan(0, $tanta['sales_revenue']);
    }

    public function test_branch_scoped_user_sees_only_their_branch(): void
    {
        $response = $this->actingAs($this->keeper())->getJson('/api/reports/branches');
        $response->assertOk();
        $this->assertSame(['br-tanta'], collect($response->json('report.rows'))->pluck('branch_id')->all());

        $this->actingAs($this->keeper())->getJson('/api/reports/inventory?branch_id=br-mahalla')->assertForbidden();
        $this->actingAs($this->keeper())->getJson('/api/reports/inventory?branch_id=all')->assertForbidden();
    }

    public function test_kitchen_cannot_open_any_report(): void
    {
        foreach (['inventory', 'waste', 'expiry', 'variance', 'dish-cost', 'suppliers', 'branches'] as $report) {
            $this->actingAs($this->kitchen())->getJson("/api/reports/{$report}")
                ->assertForbidden();
        }
    }

    public function test_csv_export_returns_a_download(): void
    {
        $response = $this->actingAs($this->owner())
            ->get('/api/reports/inventory?branch_id=br-tanta&format=csv');

        $response->assertOk();
        $this->assertSame('text/csv; charset=UTF-8', $response->headers->get('Content-Type'));
        $this->assertStringContainsString('attachment;', $response->headers->get('Content-Disposition'));
        $this->assertStringContainsString('دجاج صدور', $response->getContent());
    }

    public function test_pdf_export_returns_a_pdf(): void
    {
        $response = $this->actingAs($this->owner())
            ->get('/api/reports/waste?branch_id=br-tanta&format=pdf');

        $response->assertOk();
        $this->assertSame('application/pdf', $response->headers->get('Content-Type'));
        $this->assertStringStartsWith('%PDF-', $response->getContent());
    }

    public function test_bad_format_is_rejected(): void
    {
        $this->actingAs($this->owner())
            ->getJson('/api/reports/inventory?format=xlsx')
            ->assertUnprocessable();
    }
}
