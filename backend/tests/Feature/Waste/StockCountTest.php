<?php

namespace Tests\Feature\Waste;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class StockCountTest extends TestCase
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

    private function manager(): User
    {
        return User::where('email', 'manager@waffer.test')->firstOrFail();
    }

    private function owner(): User
    {
        return User::where('email', 'owner@waffer.test')->firstOrFail();
    }

    private function kitchen(): User
    {
        return User::where('email', 'kitchen@waffer.test')->firstOrFail();
    }

    private function tomatoStock(): mixed
    {
        $inventory = $this->actingAs($this->keeper())->getJson('/api/inventory?branch_id=br-tanta');
        $tomato = collect($inventory->json('inventory.materials'))->firstWhere('id', 'm-tomato');

        return $tomato['stock'];
    }

    private function createDraft(array $items = [['ingredient_id' => 'm-tomato', 'counted_qty' => 20]]): array
    {
        $response = $this->actingAs($this->keeper())->postJson('/api/stock-counts', [
            'branch_id' => 'br-tanta',
            'items' => $items,
        ]);
        $response->assertCreated();

        return $response->json('stock_count');
    }

    private function submitAndApprove(array $count): array
    {
        $this->actingAs($this->keeper())->postJson("/api/stock-counts/{$count['id']}/submit")
            ->assertOk();
        $response = $this->actingAs($this->manager())->postJson("/api/stock-counts/{$count['id']}/approve");
        $response->assertOk();

        return $response->json('stock_count');
    }

    public function test_seeded_counts_mirror_the_mock(): void
    {
        $response = $this->actingAs($this->owner())->getJson('/api/stock-counts');

        $response->assertOk()->assertJsonCount(3, 'stock_counts');

        $counts = collect($response->json('stock_counts'))->keyBy('id');
        $this->assertSame('pending_approval', $counts['sc-88']['status']);
        $this->assertSame(-3.2, $counts['sc-88']['total_diff']);
        $this->assertFalse($counts['sc-88']['variance_final']);
        $this->assertSame(5, $counts['sc-88']['items_count']);

        $this->assertSame('approved', $counts['sc-87']['status']);
        $this->assertSame(-1.1, $counts['sc-87']['total_diff']);
        $this->assertTrue($counts['sc-87']['variance_final']);
        $this->assertSame(8, $counts['sc-87']['items_count']);

        $this->assertSame('pending_approval', $counts['sc-86']['status']);
        $this->assertSame(0.8, $counts['sc-86']['total_diff']);
        $this->assertSame(4, $counts['sc-86']['items_count']);
    }

    public function test_keeper_creates_draft_count_without_touching_stock(): void
    {
        $count = $this->createDraft([
            ['ingredient_id' => 'm-tomato', 'counted_qty' => 20],
            ['ingredient_id' => 'm-chicken', 'counted_qty' => 28],
        ]);

        $this->assertSame('SC-89', $count['number']);
        $this->assertSame('draft', $count['status']);
        $this->assertSame(2, $count['items_count']);
        // Preview variance: tomato 20 vs 22 on hand.
        $this->assertSame(-2, $count['items'][0]['difference']);
        $this->assertFalse($count['variance_final']);

        $this->assertSame(22, $this->tomatoStock());
    }

    public function test_update_draft_replaces_items(): void
    {
        $count = $this->createDraft();

        $response = $this->actingAs($this->keeper())->putJson("/api/stock-counts/{$count['id']}", [
            'items' => [['ingredient_id' => 'm-milk', 'counted_qty' => 5]],
        ]);

        $response->assertOk()->assertJsonPath('stock_count.items_count', 1)
            ->assertJsonPath('stock_count.items.0.ingredient_id', 'm-milk');
    }

    public function test_submit_moves_draft_to_pending(): void
    {
        $count = $this->createDraft();

        $response = $this->actingAs($this->keeper())->postJson("/api/stock-counts/{$count['id']}/submit");

        $response->assertOk()->assertJsonPath('stock_count.status', 'pending_approval');
        $this->assertNotNull($response->json('stock_count.submitted_at'));
    }

    public function test_approve_adjusts_stock_and_writes_snapshots(): void
    {
        $count = $this->createDraft([
            ['ingredient_id' => 'm-tomato', 'counted_qty' => 20],
            ['ingredient_id' => 'm-chicken', 'counted_qty' => 30],
        ]);
        $approved = $this->submitAndApprove($count);

        $this->assertSame('approved', $approved['status']);
        $this->assertSame(-2, $approved['total_diff']);
        $this->assertTrue($approved['variance_final']);

        $tomato = collect($approved['items'])->firstWhere('ingredient_id', 'm-tomato');
        $this->assertSame(22, $tomato['theoretical_qty']);
        $this->assertSame(-2, $tomato['difference']);
        $this->assertSame(-9.09, $tomato['difference_pct']);
        $this->assertTrue($tomato['exceeds_tolerance']);

        // Tomato stock in Tanta drops from 22 to the counted 20.
        $this->assertSame(20, $this->tomatoStock());

        $this->assertDatabaseHas('variance_snapshots', [
            'stock_count_id' => $count['id'],
            'ingredient_id' => 'm-tomato',
            'theoretical_qty' => 22,
            'counted_qty' => 20,
            'difference' => -2,
            'exceeds_tolerance' => true,
        ]);
        $this->assertDatabaseHas('inventory_movements', [
            'reference_type' => 'stock_count',
            'reference_id' => $count['id'],
            'type' => 'count',
            'qty' => -2,
        ]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'count.approved']);
    }

    public function test_approve_surplus_creates_an_adjustment_batch(): void
    {
        $count = $this->createDraft([
            ['ingredient_id' => 'm-milk', 'counted_qty' => 10],
        ]);
        $this->submitAndApprove($count);

        // Milk stock in Tanta grows from 8 to the counted 10.
        $inventory = $this->actingAs($this->keeper())->getJson('/api/inventory?branch_id=br-tanta');
        $milk = collect($inventory->json('inventory.materials'))->firstWhere('id', 'm-milk');
        $this->assertSame(10, $milk['stock']);

        $this->assertDatabaseHas('inventory_batches', [
            'ingredient_id' => 'm-milk',
            'branch_id' => 'br-tanta',
            'qty_remaining' => 2,
            'unit_cost' => 30,
        ]);
        $this->assertDatabaseHas('inventory_movements', [
            'reference_type' => 'stock_count',
            'reference_id' => $count['id'],
            'type' => 'count',
            'qty' => 2,
        ]);
    }

    public function test_keeper_cannot_approve_count(): void
    {
        $count = $this->createDraft();
        $this->actingAs($this->keeper())->postJson("/api/stock-counts/{$count['id']}/submit")
            ->assertOk();

        $this->actingAs($this->keeper())->postJson("/api/stock-counts/{$count['id']}/approve")
            ->assertForbidden();
    }

    public function test_approve_a_draft_returns_422(): void
    {
        $count = $this->createDraft();

        $this->actingAs($this->manager())->postJson("/api/stock-counts/{$count['id']}/approve")
            ->assertUnprocessable();
    }

    public function test_delete_draft_works_but_submitted_cannot_be_deleted(): void
    {
        $count = $this->createDraft();
        $this->actingAs($this->keeper())->deleteJson("/api/stock-counts/{$count['id']}")
            ->assertNoContent();
        $this->assertSoftDeleted('stock_counts', ['id' => $count['id']]);

        $submitted = $this->createDraft();
        $this->actingAs($this->keeper())->postJson("/api/stock-counts/{$submitted['id']}/submit")
            ->assertOk();
        $this->actingAs($this->keeper())->deleteJson("/api/stock-counts/{$submitted['id']}")
            ->assertUnprocessable();
    }

    public function test_kitchen_cannot_create_count(): void
    {
        $this->actingAs($this->kitchen())->postJson('/api/stock-counts', [
            'branch_id' => 'br-tanta',
            'items' => [['ingredient_id' => 'm-tomato', 'counted_qty' => 20]],
        ])->assertForbidden();
    }

    public function test_cross_branch_count_is_forbidden(): void
    {
        $this->actingAs($this->keeper())->postJson('/api/stock-counts', [
            'branch_id' => 'br-mahalla',
            'items' => [['ingredient_id' => 'm-tomato', 'counted_qty' => 20]],
        ])->assertForbidden();

        $this->actingAs($this->keeper())->getJson('/api/stock-counts?branch_id=all')
            ->assertForbidden();
        $this->actingAs($this->keeper())->getJson('/api/stock-counts/sc-86')
            ->assertForbidden();
    }

    public function test_count_validation_rejects_duplicate_ingredients(): void
    {
        $this->actingAs($this->keeper())->postJson('/api/stock-counts', [
            'branch_id' => 'br-tanta',
            'items' => [
                ['ingredient_id' => 'm-tomato', 'counted_qty' => 20],
                ['ingredient_id' => 'm-tomato', 'counted_qty' => 21],
            ],
        ])->assertUnprocessable();
    }

    public function test_update_submitted_count_returns_422(): void
    {
        $count = $this->createDraft();
        $this->actingAs($this->keeper())->postJson("/api/stock-counts/{$count['id']}/submit")
            ->assertOk();

        $this->actingAs($this->keeper())->putJson("/api/stock-counts/{$count['id']}", [
            'items' => [['ingredient_id' => 'm-milk', 'counted_qty' => 5]],
        ])->assertUnprocessable();
    }
}
