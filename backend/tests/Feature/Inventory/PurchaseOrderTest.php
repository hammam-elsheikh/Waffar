<?php

namespace Tests\Feature\Inventory;

use App\Models\PurchaseOrder;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PurchaseOrderTest extends TestCase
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

    private function owner(): User
    {
        return User::where('email', 'owner@waffer.test')->firstOrFail();
    }

    public function test_purchase_orders_are_listed_for_the_branch(): void
    {
        $response = $this->actingAs($this->keeper())->getJson('/api/purchase-orders');

        $response->assertOk();
        $numbers = array_column($response->json('purchase_orders'), 'number');
        $this->assertContains('PO-1041', $numbers);
        $this->assertContains('PO-1040', $numbers);
        $this->assertContains('PO-1038', $numbers);
        $this->assertNotContains('PO-1039', $numbers); // Mahalla order
    }

    public function test_purchase_order_can_be_created_as_draft_with_auto_number(): void
    {
        $response = $this->actingAs($this->keeper())->postJson('/api/purchase-orders', [
            'supplier_id' => 's-nile',
            'branch_id' => 'br-tanta',
            'expected_date' => now()->addDays(2)->toDateString(),
            'items' => [
                ['ingredient_id' => 'm-chicken', 'qty' => 25, 'unit_cost' => 180],
            ],
        ]);

        $response->assertCreated()
            ->assertJsonPath('purchase_order.number', 'PO-1042')
            ->assertJsonPath('purchase_order.status', 'draft')
            ->assertJsonPath('purchase_order.total_value', 4500);

        $this->assertDatabaseHas('purchase_orders', ['number' => 'PO-1042', 'status' => 'draft']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'inventory.purchase_order.created']);
    }

    public function test_purchase_order_creation_validates_items(): void
    {
        $response = $this->actingAs($this->keeper())->postJson('/api/purchase-orders', [
            'supplier_id' => 's-nile',
            'branch_id' => 'br-tanta',
            'items' => [],
        ]);

        $response->assertUnprocessable()->assertJsonValidationErrors(['items']);
    }

    public function test_draft_order_can_be_sent(): void
    {
        $order = PurchaseOrder::where('number', 'PO-1038')->firstOrFail();

        $response = $this->actingAs($this->keeper())->postJson("/api/purchase-orders/{$order->id}/send");

        $response->assertOk()->assertJsonPath('purchase_order.status', 'sent');
        $this->assertDatabaseHas('purchase_orders', ['number' => 'PO-1038', 'status' => 'sent']);
    }

    public function test_sent_order_cannot_be_sent_again(): void
    {
        $order = PurchaseOrder::where('number', 'PO-1041')->firstOrFail();

        $this->actingAs($this->keeper())->postJson("/api/purchase-orders/{$order->id}/send")
            ->assertUnprocessable();
    }

    public function test_draft_order_can_be_updated_but_sent_cannot(): void
    {
        $draft = PurchaseOrder::where('number', 'PO-1038')->firstOrFail();

        $response = $this->actingAs($this->keeper())->putJson("/api/purchase-orders/{$draft->id}", [
            'items' => [
                ['ingredient_id' => 'm-bun', 'qty' => 150, 'unit_cost' => 4],
            ],
        ]);
        $response->assertOk()->assertJsonPath('purchase_order.items.0.qty', 150);

        $sent = PurchaseOrder::where('number', 'PO-1041')->firstOrFail();
        $this->actingAs($this->keeper())->putJson("/api/purchase-orders/{$sent->id}", [
            'notes' => 'تعديل',
        ])->assertUnprocessable();
    }

    public function test_draft_order_can_be_deleted_but_sent_cannot(): void
    {
        $draft = PurchaseOrder::where('number', 'PO-1038')->firstOrFail();
        $this->actingAs($this->keeper())->deleteJson("/api/purchase-orders/{$draft->id}")->assertNoContent();
        $this->assertSoftDeleted('purchase_orders', ['number' => 'PO-1038']);

        $sent = PurchaseOrder::where('number', 'PO-1041')->firstOrFail();
        $this->actingAs($this->keeper())->deleteJson("/api/purchase-orders/{$sent->id}")
            ->assertUnprocessable();
    }

    public function test_cross_branch_purchase_order_access_returns_403(): void
    {
        // The keeper (Tanta) may not create in Mahalla or read a Mahalla order.
        $response = $this->actingAs($this->keeper())->postJson('/api/purchase-orders', [
            'supplier_id' => 's-nile',
            'branch_id' => 'br-mahalla',
            'items' => [
                ['ingredient_id' => 'm-chicken', 'qty' => 5, 'unit_cost' => 180],
            ],
        ]);
        $response->assertForbidden();

        $mahallaOrder = PurchaseOrder::where('number', 'PO-1039')->firstOrFail();
        $this->actingAs($this->keeper())->getJson("/api/purchase-orders/{$mahallaOrder->id}")
            ->assertForbidden();

        // The owner may.
        $this->actingAs($this->owner())->getJson("/api/purchase-orders/{$mahallaOrder->id}")
            ->assertOk();
    }

    public function test_kitchen_cannot_create_purchase_orders_but_can_read_them_without_money(): void
    {
        $this->actingAs($this->kitchen())->postJson('/api/purchase-orders', [
            'supplier_id' => 's-nile',
            'branch_id' => 'br-tanta',
            'items' => [
                ['ingredient_id' => 'm-chicken', 'qty' => 5, 'unit_cost' => 180],
            ],
        ])->assertForbidden();

        $response = $this->actingAs($this->kitchen())->getJson('/api/purchase-orders');
        $response->assertOk();
        $this->assertStringNotContainsString('unit_cost', json_encode($response->json('purchase_orders')));
        $this->assertStringNotContainsString('total_value', json_encode($response->json('purchase_orders')));
    }

    public function test_manager_of_tanta_cannot_send_a_mahalla_order(): void
    {
        $mahallaOrder = PurchaseOrder::where('number', 'PO-1039')->firstOrFail();

        $this->actingAs($this->manager())->postJson("/api/purchase-orders/{$mahallaOrder->id}/send")
            ->assertForbidden();
    }
}
