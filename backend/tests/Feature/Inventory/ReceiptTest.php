<?php

namespace Tests\Feature\Inventory;

use App\Models\PurchaseOrder;
use App\Models\User;
use Carbon\Carbon;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ReceiptTest extends TestCase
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

    public function test_receipt_without_an_order_creates_a_batch_and_a_movement(): void
    {
        $response = $this->actingAs($this->keeper())->postJson('/api/receipts', [
            'supplier_id' => 's-delta',
            'branch_id' => 'br-tanta',
            'items' => [
                [
                    'ingredient_id' => 'm-tomato',
                    'qty' => 10,
                    'unit_cost' => 18,
                    'expiry_date' => Carbon::today()->addDays(10)->toDateString(),
                ],
            ],
        ]);

        $response->assertCreated()->assertJsonPath('receipt.items.0.qty', 10);
        $batchId = $response->json('receipt.items.0.batch_id');

        $this->assertDatabaseHas('inventory_batches', [
            'id' => $batchId,
            'ingredient_id' => 'm-tomato',
            'branch_id' => 'br-tanta',
            'qty_remaining' => 10,
            'unit_cost' => 18,
        ]);
        $this->assertDatabaseHas('inventory_movements', [
            'batch_id' => $batchId,
            'type' => 'receipt',
            'qty' => 10,
        ]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'inventory.receipt.created']);

        // Tomato stock in Tanta grows from 22 to 32.
        $inventory = $this->actingAs($this->keeper())->getJson('/api/inventory?branch_id=br-tanta');
        $tomato = collect($inventory->json('inventory.materials'))->firstWhere('id', 'm-tomato');
        $this->assertSame(32, $tomato['stock']);
    }

    public function test_receipt_against_a_purchase_order_updates_its_status(): void
    {
        $order = PurchaseOrder::where('number', 'PO-1041')->firstOrFail();

        // Receive the chicken line only: the order becomes partially received.
        $response = $this->actingAs($this->keeper())->postJson('/api/receipts', [
            'purchase_order_id' => $order->id,
            'supplier_id' => 's-nile',
            'branch_id' => 'br-tanta',
            'items' => [
                ['ingredient_id' => 'm-chicken', 'qty' => 30, 'unit_cost' => 180],
            ],
        ]);
        $response->assertCreated();
        $this->assertDatabaseHas('purchase_orders', ['number' => 'PO-1041', 'status' => 'partially_received']);
        $this->assertDatabaseHas('purchase_order_items', [
            'purchase_order_id' => $order->id,
            'ingredient_id' => 'm-chicken',
            'received_qty' => 30,
        ]);

        // Receive the beef line: the order is now fully received.
        $this->actingAs($this->keeper())->postJson('/api/receipts', [
            'purchase_order_id' => $order->id,
            'supplier_id' => 's-nile',
            'branch_id' => 'br-tanta',
            'items' => [
                ['ingredient_id' => 'm-beef', 'qty' => 15, 'unit_cost' => 320],
            ],
        ])->assertCreated();
        $this->assertDatabaseHas('purchase_orders', ['number' => 'PO-1041', 'status' => 'received']);
    }

    public function test_receipt_against_a_draft_order_is_rejected(): void
    {
        $order = PurchaseOrder::where('number', 'PO-1038')->firstOrFail();

        $response = $this->actingAs($this->keeper())->postJson('/api/receipts', [
            'purchase_order_id' => $order->id,
            'supplier_id' => 's-nour',
            'branch_id' => 'br-tanta',
            'items' => [
                ['ingredient_id' => 'm-bun', 'qty' => 50, 'unit_cost' => 4],
            ],
        ]);

        $response->assertUnprocessable();
    }

    public function test_receipt_with_a_mismatched_supplier_is_rejected(): void
    {
        $order = PurchaseOrder::where('number', 'PO-1041')->firstOrFail();

        $response = $this->actingAs($this->keeper())->postJson('/api/receipts', [
            'purchase_order_id' => $order->id,
            'supplier_id' => 's-delta',
            'branch_id' => 'br-tanta',
            'items' => [
                ['ingredient_id' => 'm-chicken', 'qty' => 5, 'unit_cost' => 180],
            ],
        ]);

        $response->assertUnprocessable();
    }

    public function test_receipt_validates_items(): void
    {
        $response = $this->actingAs($this->keeper())->postJson('/api/receipts', [
            'supplier_id' => 's-nile',
            'branch_id' => 'br-tanta',
            'items' => [
                ['ingredient_id' => 'm-nope', 'qty' => 0, 'unit_cost' => -5],
            ],
        ]);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors([
                'items.0.ingredient_id',
                'items.0.qty',
                'items.0.unit_cost',
            ]);
    }

    public function test_cross_branch_receipt_returns_403(): void
    {
        $response = $this->actingAs($this->keeper())->postJson('/api/receipts', [
            'supplier_id' => 's-nile',
            'branch_id' => 'br-mahalla',
            'items' => [
                ['ingredient_id' => 'm-chicken', 'qty' => 5, 'unit_cost' => 180],
            ],
        ]);

        $response->assertForbidden();
    }

    public function test_kitchen_cannot_create_receipts(): void
    {
        $response = $this->actingAs($this->kitchen())->postJson('/api/receipts', [
            'supplier_id' => 's-nile',
            'branch_id' => 'br-tanta',
            'items' => [
                ['ingredient_id' => 'm-chicken', 'qty' => 5, 'unit_cost' => 180],
            ],
        ]);

        $response->assertForbidden();
    }

    public function test_receipts_are_listed_for_the_branch(): void
    {
        $this->actingAs($this->keeper())->postJson('/api/receipts', [
            'supplier_id' => 's-delta',
            'branch_id' => 'br-tanta',
            'items' => [
                ['ingredient_id' => 'm-tomato', 'qty' => 10, 'unit_cost' => 18],
            ],
        ])->assertCreated();

        $response = $this->actingAs($this->keeper())->getJson('/api/receipts?branch_id=br-tanta');
        $response->assertOk();
        $this->assertCount(1, $response->json('receipts'));
        $this->assertSame('مزارع الدلتا للخضار', $response->json('receipts.0.supplier_name'));
    }
}
