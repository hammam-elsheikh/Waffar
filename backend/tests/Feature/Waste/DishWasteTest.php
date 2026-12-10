<?php

namespace Tests\Feature\Waste;

use App\Models\InventoryBatch;
use App\Models\MenuItem;
use App\Models\Notification;
use App\Models\User;
use App\Models\WasteRecord;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Dish waste: a wasted dish is stored as one record per recipe line,
 * sharing a group id. The auto-approve limit applies to the TOTAL
 * (dish cost × qty); approval acts on the whole group at once.
 */
class DishWasteTest extends TestCase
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

    private function kitchen(): User
    {
        return User::where('email', 'kitchen@waffer.test')->firstOrFail();
    }

    private function stockFor(string $ingredientId, string $branchId = 'br-tanta'): float
    {
        return (float) InventoryBatch::query()
            ->where('ingredient_id', $ingredientId)
            ->where('branch_id', $branchId)
            ->where('qty_remaining', '>', 0)
            ->sum('qty_remaining');
    }

    private function logDish(int $qty, string $reason = 'expired', ?User $user = null)
    {
        return $this->actingAs($user ?? $this->keeper())->postJson('/api/waste', [
            'branch_id' => 'br-tanta',
            'type' => 'dish',
            'menu_item_id' => 'd-chicken-burger',
            'reason_id' => $reason,
            'qty' => $qty,
        ]);
    }

    public function test_dish_waste_deducts_each_ingredient_fefo(): void
    {
        // Chicken burger recipe: 0.2 kg chicken, 1 bun, 0.05 tomato, 0.03 onion.
        // Dish cost 41.35 EGP; 2 dishes = 82.70, auto-approved.
        $response = $this->logDish(2);

        $response->assertCreated()
            ->assertJsonPath('waste.status', 'approved')
            ->assertJsonPath('waste_group.menu_item_id', 'd-chicken-burger')
            ->assertJsonPath('waste_group.menu_item_name', 'تشيكن برجر')
            ->assertJsonPath('waste_group.dish_qty', 2)
            ->assertJsonPath('waste_group.total_value', 82.7);

        $groupId = $response->json('waste_group.group_id');
        $this->assertNotEmpty($groupId);
        $this->assertSame(4, WasteRecord::where('group_id', $groupId)->count());
        $this->assertSame(
            ['m-bun', 'm-chicken', 'm-onion', 'm-tomato'],
            WasteRecord::where('group_id', $groupId)->orderBy('ingredient_id')->pluck('ingredient_id')->all(),
        );

        $lines = collect($response->json('waste_group.records'))->keyBy('ingredient_id');
        $this->assertSame(72, $lines['m-chicken']['gross_value']);
        $this->assertSame(8, $lines['m-bun']['gross_value']);
        $this->assertSame(1.8, $lines['m-tomato']['gross_value']);
        $this->assertSame(0.9, $lines['m-onion']['gross_value']);

        $this->assertSame(29.6, $this->stockFor('m-chicken'));
        $this->assertSame(58.0, $this->stockFor('m-bun'));
        $this->assertSame(21.9, $this->stockFor('m-tomato'));
        $this->assertSame(25.94, $this->stockFor('m-onion'));

        $this->assertDatabaseHas('inventory_movements', [
            'reference_type' => 'waste',
            'reference_id' => $lines['m-chicken']['id'],
            'qty' => -0.4,
        ]);
    }

    public function test_big_dish_waste_stays_pending_and_group_approve_deducts_all_lines(): void
    {
        // 20 burgers = 827 EGP — over the 500 limit, waits for review.
        $response = $this->logDish(20, 'damaged');

        $response->assertCreated()
            ->assertJsonPath('waste.status', 'pending')
            ->assertJsonPath('waste_group.total_value', 827);

        $groupId = $response->json('waste_group.group_id');
        $firstLineId = $response->json('waste.id');
        $this->assertSame(30.0, $this->stockFor('m-chicken'));

        // The dish notification fires with the dish name in it.
        $notification = Notification::query()->where('type', 'waste_review')->latest('id')->firstOrFail();
        $this->assertSame('هدر طبق محتاج مراجعة', $notification->title);
        $this->assertStringContainsString('20 × تشيكن برجر', $notification->body);
        $this->assertStringContainsString('827', $notification->body);

        // Approving one line approves the whole group and deducts all lines.
        $approve = $this->actingAs($this->manager())->postJson("/api/waste/{$firstLineId}/approve", []);
        $approve->assertOk()->assertJsonPath('waste.status', 'approved');

        $this->assertSame(4, WasteRecord::where('group_id', $groupId)->where('status', 'approved')->count());
        $this->assertSame(26.0, $this->stockFor('m-chicken'));
        $this->assertSame(40.0, $this->stockFor('m-bun'));
    }

    public function test_group_reject_deducts_nothing(): void
    {
        $response = $this->logDish(20, 'damaged');
        $groupId = $response->json('waste_group.group_id');
        $firstLineId = $response->json('waste.id');

        $reject = $this->actingAs($this->manager())->postJson("/api/waste/{$firstLineId}/reject", []);
        $reject->assertOk()->assertJsonPath('waste.status', 'rejected');

        $this->assertSame(4, WasteRecord::where('group_id', $groupId)->where('status', 'rejected')->count());
        $this->assertSame(30.0, $this->stockFor('m-chicken'));
        $this->assertSame(60.0, $this->stockFor('m-bun'));
    }

    public function test_dish_waste_with_insufficient_stock_returns_422_and_creates_nothing(): void
    {
        // 500 burgers need 100 kg chicken; Tanta holds 30 kg.
        $response = $this->logDish(500);

        $response->assertUnprocessable();
        $this->assertSame(19, WasteRecord::count());
        $this->assertSame(30.0, $this->stockFor('m-chicken'));
        $this->assertSame(6, Notification::count());
    }

    public function test_dish_without_active_recipe_returns_422(): void
    {
        MenuItem::create(['id' => 'd-test-no-recipe', 'name' => 'طبق تجريبي', 'category' => 'تجريبي', 'price' => 50]);

        $response = $this->actingAs($this->keeper())->postJson('/api/waste', [
            'branch_id' => 'br-tanta',
            'type' => 'dish',
            'menu_item_id' => 'd-test-no-recipe',
            'reason_id' => 'expired',
            'qty' => 1,
        ]);

        $response->assertUnprocessable()->assertJsonValidationErrors('menu_item_id');
        $this->assertSame(19, WasteRecord::count());
    }

    public function test_kitchen_can_log_dish_waste_but_sees_no_money(): void
    {
        $response = $this->logDish(1, 'expired', $this->kitchen());

        $response->assertCreated()->assertJsonPath('waste.status', 'approved');
        $this->assertArrayNotHasKey('unit_cost', $response->json('waste'));
        $this->assertArrayNotHasKey('gross_value', $response->json('waste'));
        $this->assertNull($response->json('waste_group.total_value'));

        $list = $this->actingAs($this->kitchen())->getJson('/api/waste?branch_id=br-tanta');
        $dishLines = collect($list->json('waste'))->where('group_id', $response->json('waste_group.group_id'));
        $this->assertCount(4, $dishLines);
        foreach ($dishLines as $line) {
            $this->assertArrayNotHasKey('unit_cost', $line);
            $this->assertArrayNotHasKey('gross_value', $line);
        }
    }

    public function test_cross_branch_dish_waste_is_forbidden(): void
    {
        $response = $this->actingAs($this->manager())->postJson('/api/waste', [
            'branch_id' => 'br-mahalla',
            'type' => 'dish',
            'menu_item_id' => 'd-chicken-burger',
            'reason_id' => 'expired',
            'qty' => 1,
        ]);

        $response->assertForbidden();
        $this->assertSame(19, WasteRecord::count());
    }

    public function test_dish_waste_validation(): void
    {
        // Half a burger is not a waste record.
        $this->logDish(1)->assertCreated();
        $fractional = $this->actingAs($this->keeper())->postJson('/api/waste', [
            'branch_id' => 'br-tanta',
            'type' => 'dish',
            'menu_item_id' => 'd-chicken-burger',
            'reason_id' => 'expired',
            'qty' => 1.5,
        ]);
        $fractional->assertUnprocessable()->assertJsonValidationErrors('qty');

        // Dish waste needs a dish, material waste needs a material — never both.
        $noDish = $this->actingAs($this->keeper())->postJson('/api/waste', [
            'branch_id' => 'br-tanta',
            'type' => 'dish',
            'reason_id' => 'expired',
            'qty' => 1,
        ]);
        $noDish->assertUnprocessable()->assertJsonValidationErrors('menu_item_id');

        $both = $this->actingAs($this->keeper())->postJson('/api/waste', [
            'branch_id' => 'br-tanta',
            'type' => 'dish',
            'ingredient_id' => 'm-chicken',
            'menu_item_id' => 'd-chicken-burger',
            'reason_id' => 'expired',
            'qty' => 1,
        ]);
        $both->assertUnprocessable()->assertJsonValidationErrors('ingredient_id');
    }
}
