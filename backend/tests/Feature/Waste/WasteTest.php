<?php

namespace Tests\Feature\Waste;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class WasteTest extends TestCase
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

    private function chickenStock(): float
    {
        $inventory = $this->actingAs($this->keeper())->getJson('/api/inventory?branch_id=br-tanta');
        $chicken = collect($inventory->json('inventory.materials'))->firstWhere('id', 'm-chicken');

        return (float) $chicken['stock'];
    }

    public function test_seeded_waste_mirrors_the_mock(): void
    {
        $response = $this->actingAs($this->owner())->getJson('/api/waste');

        $response->assertOk()
            ->assertJsonPath('records_count', 19)
            ->assertJsonPath('total_value', 14090);

        $pending = collect($response->json('waste'))->firstWhere('id', 'w-07');
        $this->assertSame('pending', $pending['status']);
        $this->assertSame(1600, $pending['gross_value']);
        $this->assertSame('m-beef', $pending['ingredient_id']);
    }

    public function test_waste_reasons_list(): void
    {
        $response = $this->actingAs($this->keeper())->getJson('/api/waste-reasons');

        $response->assertOk()->assertJsonCount(5, 'waste_reasons');
        $this->assertSame(
            ['expired', 'damaged', 'overproduction', 'prep_error', 'customer_return'],
            collect($response->json('waste_reasons'))->pluck('id')->all(),
        );
    }

    public function test_small_waste_auto_approves_and_deducts_stock(): void
    {
        // Tanta chicken is 30 kg (12 @180 + 18 @175, FEFO takes the 180 batch).
        $response = $this->actingAs($this->keeper())->postJson('/api/waste', [
            'branch_id' => 'br-tanta',
            'ingredient_id' => 'm-chicken',
            'reason_id' => 'expired',
            'qty' => 2,
        ]);

        $response->assertCreated()
            ->assertJsonPath('waste.status', 'approved')
            ->assertJsonPath('waste.unit_cost', 180)
            ->assertJsonPath('waste.gross_value', 360);
        $this->assertNotNull($response->json('waste.deducted_at'));

        $this->assertSame(28.0, $this->chickenStock());
        $this->assertDatabaseHas('inventory_movements', [
            'reference_type' => 'waste',
            'reference_id' => $response->json('waste.id'),
            'type' => 'waste',
            'qty' => -2,
        ]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'waste.logged']);
    }

    public function test_big_waste_stays_pending_and_deducts_nothing(): void
    {
        $response = $this->actingAs($this->keeper())->postJson('/api/waste', [
            'branch_id' => 'br-tanta',
            'ingredient_id' => 'm-beef',
            'reason_id' => 'damaged',
            'qty' => 5,
        ]);

        $response->assertCreated()
            ->assertJsonPath('waste.status', 'pending')
            ->assertJsonPath('waste.gross_value', 1600);
        $this->assertNull($response->json('waste.deducted_at'));

        // Beef is still 14 kg — nothing was deducted.
        $inventory = $this->actingAs($this->keeper())->getJson('/api/inventory?branch_id=br-tanta');
        $beef = collect($inventory->json('inventory.materials'))->firstWhere('id', 'm-beef');
        $this->assertSame(14, $beef['stock']);
        $this->assertDatabaseMissing('inventory_movements', [
            'reference_type' => 'waste',
            'reference_id' => $response->json('waste.id'),
        ]);
    }

    public function test_manager_approves_pending_waste_and_stock_drops(): void
    {
        // w-07 is the seeded pending record: 5 kg beef, 1,600 EGP.
        $response = $this->actingAs($this->manager())->postJson('/api/waste/w-07/approve', [
            'review_notes' => 'تمت المراجعة، الهدر حقيقي.',
        ]);

        $response->assertOk()
            ->assertJsonPath('waste.status', 'approved')
            ->assertJsonPath('waste.review_notes', 'تمت المراجعة، الهدر حقيقي.');
        $this->assertNotNull($response->json('waste.deducted_at'));

        $inventory = $this->actingAs($this->keeper())->getJson('/api/inventory?branch_id=br-tanta');
        $beef = collect($inventory->json('inventory.materials'))->firstWhere('id', 'm-beef');
        $this->assertSame(9, $beef['stock']);

        $this->assertDatabaseHas('inventory_movements', [
            'reference_type' => 'waste',
            'reference_id' => 'w-07',
            'type' => 'waste',
            'qty' => -5,
        ]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'waste.approved']);
    }

    public function test_manager_rejects_pending_waste_without_deduction(): void
    {
        $created = $this->actingAs($this->keeper())->postJson('/api/waste', [
            'branch_id' => 'br-tanta',
            'ingredient_id' => 'm-beef',
            'reason_id' => 'damaged',
            'qty' => 2,
        ]);
        $id = $created->json('waste.id');
        $this->assertSame('pending', $created->json('waste.status'));

        $response = $this->actingAs($this->manager())->postJson("/api/waste/{$id}/reject", []);

        $response->assertOk()->assertJsonPath('waste.status', 'rejected');

        $inventory = $this->actingAs($this->keeper())->getJson('/api/inventory?branch_id=br-tanta');
        $beef = collect($inventory->json('inventory.materials'))->firstWhere('id', 'm-beef');
        $this->assertSame(14, $beef['stock']);
        $this->assertDatabaseMissing('inventory_movements', [
            'reference_type' => 'waste',
            'reference_id' => $id,
        ]);
    }

    public function test_keeper_cannot_review_waste(): void
    {
        $this->actingAs($this->keeper())->postJson('/api/waste/w-07/approve', [])
            ->assertForbidden();
        $this->actingAs($this->keeper())->postJson('/api/waste/w-07/reject', [])
            ->assertForbidden();
    }

    public function test_approve_already_reviewed_waste_returns_422(): void
    {
        $this->actingAs($this->manager())->postJson('/api/waste/w-01/approve', [])
            ->assertUnprocessable();
    }

    public function test_kitchen_can_log_waste_but_sees_no_money(): void
    {
        $response = $this->actingAs($this->kitchen())->postJson('/api/waste', [
            'branch_id' => 'br-tanta',
            'ingredient_id' => 'm-tomato',
            'reason_id' => 'prep_error',
            'qty' => 2,
        ]);

        $response->assertCreated()->assertJsonPath('waste.status', 'approved');
        $this->assertArrayNotHasKey('unit_cost', $response->json('waste'));
        $this->assertArrayNotHasKey('gross_value', $response->json('waste'));

        $list = $this->actingAs($this->kitchen())->getJson('/api/waste');
        $list->assertOk()->assertJsonPath('total_value', null);
        foreach ($list->json('waste') as $record) {
            $this->assertArrayNotHasKey('unit_cost', $record);
            $this->assertArrayNotHasKey('gross_value', $record);
        }
    }

    public function test_waste_list_filters(): void
    {
        $pending = $this->actingAs($this->owner())->getJson('/api/waste?status=pending');
        $pending->assertOk()->assertJsonPath('records_count', 1)
            ->assertJsonPath('waste.0.id', 'w-07');

        $expired = $this->actingAs($this->owner())->getJson('/api/waste?reason_id=expired');
        $expired->assertOk()->assertJsonPath('records_count', 8);

        $mahalla = $this->actingAs($this->owner())->getJson('/api/waste?branch_id=br-mahalla');
        $mahalla->assertOk()->assertJsonPath('records_count', 3)
            ->assertJsonPath('total_value', 1890);
    }

    public function test_cross_branch_waste_is_forbidden(): void
    {
        // Keeper is Tanta-scoped: logging for Mahalla, or reading it, is 403.
        $this->actingAs($this->keeper())->postJson('/api/waste', [
            'branch_id' => 'br-mahalla',
            'ingredient_id' => 'm-chicken',
            'reason_id' => 'expired',
            'qty' => 1,
        ])->assertForbidden();

        $this->actingAs($this->keeper())->getJson('/api/waste?branch_id=br-mahalla')
            ->assertForbidden();
        $this->actingAs($this->keeper())->getJson('/api/waste?branch_id=all')
            ->assertForbidden();
        $this->actingAs($this->keeper())->getJson('/api/waste/w-17')->assertForbidden();
    }

    public function test_waste_with_insufficient_stock_returns_422(): void
    {
        $this->actingAs($this->keeper())->postJson('/api/waste', [
            'branch_id' => 'br-tanta',
            'ingredient_id' => 'm-chicken',
            'reason_id' => 'expired',
            'qty' => 100,
        ])->assertUnprocessable();
    }

    public function test_waste_validation(): void
    {
        $this->actingAs($this->keeper())->postJson('/api/waste', [
            'branch_id' => 'br-tanta',
            'ingredient_id' => 'm-chicken',
            'qty' => 1,
        ])->assertUnprocessable();

        $this->actingAs($this->keeper())->postJson('/api/waste', [
            'branch_id' => 'br-tanta',
            'ingredient_id' => 'm-chicken',
            'reason_id' => 'expired',
            'qty' => 0,
        ])->assertUnprocessable();
    }
}
