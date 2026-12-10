<?php

namespace App\Services;

use App\Enums\MovementType;
use App\Models\Ingredient;
use App\Models\InventoryMovement;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use App\Models\Receipt;
use App\Models\Supplier;
use App\Models\Unit;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Inventory write operations: catalog, purchase orders, receipts.
 * HTTP concerns (validation, responses) live in the controllers; this
 * service only decides what happens and persists it. Every write is
 * audited (plan rule #3).
 */
class InventoryService
{
    public function __construct(
        private readonly AuditLogger $audit,
        private readonly BranchScope $branches,
        private readonly StockService $stock,
    ) {}

    // ------------------------------------------------------------------
    // Catalog: ingredients, units, suppliers
    // ------------------------------------------------------------------

    public function createIngredient(array $data, Request $request): Ingredient
    {
        $ingredient = Ingredient::create([
            'id' => $data['id'] ?? 'm-'.Str::slug($data['name'], '-'),
            'name' => $data['name'],
            'category_id' => $data['category_id'],
            'base_unit_id' => $data['base_unit_id'],
            'par_level' => $data['par_level'],
            'default_unit_cost' => $data['default_unit_cost'],
        ]);

        $this->audit->log($request->user(), 'inventory.ingredient.created', $ingredient, [], $request);

        return $ingredient;
    }

    public function updateIngredient(Ingredient $ingredient, array $data, Request $request): Ingredient
    {
        $ingredient->update($data);

        $this->audit->log($request->user(), 'inventory.ingredient.updated', $ingredient, [], $request);

        return $ingredient->fresh();
    }

    /** An ingredient holding stock cannot be deleted — stock first. */
    public function deleteIngredient(Ingredient $ingredient, Request $request): void
    {
        if ($this->stock->stockForIngredient($ingredient->id, null) > 0) {
            abort(422, 'مينفعش تحذف خامة لسه ليها مخزون. صفّر المخزون الأول.');
        }

        $ingredient->delete();

        $this->audit->log($request->user(), 'inventory.ingredient.deleted', $ingredient, [], $request);
    }

    public function createUnit(array $data, Request $request): Unit
    {
        $unit = Unit::create(['name' => $data['name']]);

        $this->audit->log($request->user(), 'inventory.unit.created', $unit, [], $request);

        return $unit;
    }

    public function updateUnit(Unit $unit, array $data, Request $request): Unit
    {
        $unit->update($data);

        $this->audit->log($request->user(), 'inventory.unit.updated', $unit, [], $request);

        return $unit->fresh();
    }

    /** A unit used as a base unit cannot be deleted. */
    public function deleteUnit(Unit $unit, Request $request): void
    {
        if ($unit->ingredients()->exists()) {
            abort(422, 'مينفعش تحذف وحدة مستخدمة كوحدة أساسية لخامات.');
        }

        $unit->delete();

        $this->audit->log($request->user(), 'inventory.unit.deleted', $unit, [], $request);
    }

    public function createSupplier(array $data, Request $request): Supplier
    {
        $supplier = Supplier::create([
            'id' => $data['id'] ?? 's-'.Str::slug($data['name'], '-'),
            'name' => $data['name'],
            'phone' => $data['phone'] ?? null,
            'email' => $data['email'] ?? null,
        ]);

        $this->audit->log($request->user(), 'inventory.supplier.created', $supplier, [], $request);

        return $supplier;
    }

    public function updateSupplier(Supplier $supplier, array $data, Request $request): Supplier
    {
        $supplier->update($data);

        $this->audit->log($request->user(), 'inventory.supplier.updated', $supplier, [], $request);

        return $supplier->fresh();
    }

    /** A supplier with orders or receipts cannot be deleted. */
    public function deleteSupplier(Supplier $supplier, Request $request): void
    {
        if ($supplier->purchaseOrders()->exists() || $supplier->receipts()->exists()) {
            abort(422, 'مينفعش تحذف مورّد عنده طلبات شراء أو استلامات.');
        }

        $supplier->delete();

        $this->audit->log($request->user(), 'inventory.supplier.deleted', $supplier, [], $request);
    }

    // ------------------------------------------------------------------
    // Purchase orders
    // ------------------------------------------------------------------

    public function createPurchaseOrder(array $data, User $user, Request $request): PurchaseOrder
    {
        $this->branches->ensureAccess($user, $data['branch_id']);

        $order = DB::transaction(function () use ($data) {
            $order = PurchaseOrder::create([
                'number' => $data['number'] ?? $this->nextOrderNumber(),
                'supplier_id' => $data['supplier_id'],
                'branch_id' => $data['branch_id'],
                'status' => 'draft',
                'expected_date' => $data['expected_date'] ?? null,
                'notes' => $data['notes'] ?? null,
            ]);

            foreach ($data['items'] as $item) {
                PurchaseOrderItem::create([
                    'purchase_order_id' => $order->id,
                    'ingredient_id' => $item['ingredient_id'],
                    'qty' => $item['qty'],
                    'unit_cost' => $item['unit_cost'],
                    'received_qty' => 0,
                ]);
            }

            return $order;
        });

        $this->audit->log($user, 'inventory.purchase_order.created', $order, [], $request);

        return $order->load('items.ingredient');
    }

    public function updatePurchaseOrder(PurchaseOrder $order, array $data, User $user, Request $request): PurchaseOrder
    {
        $this->branches->ensureAccess($user, $order->branch_id);

        if (! $order->status->canBeEdited()) {
            abort(422, 'طلب الشراء ده مش مسودة — مينفعش يتعدّل بعد ما اتبعت.');
        }

        DB::transaction(function () use ($order, $data) {
            $order->update([
                'supplier_id' => $data['supplier_id'] ?? $order->supplier_id,
                'expected_date' => $data['expected_date'] ?? $order->expected_date,
                'notes' => $data['notes'] ?? $order->notes,
            ]);

            if (isset($data['items'])) {
                $order->items()->delete();
                foreach ($data['items'] as $item) {
                    PurchaseOrderItem::create([
                        'purchase_order_id' => $order->id,
                        'ingredient_id' => $item['ingredient_id'],
                        'qty' => $item['qty'],
                        'unit_cost' => $item['unit_cost'],
                        'received_qty' => 0,
                    ]);
                }
            }
        });

        $this->audit->log($user, 'inventory.purchase_order.updated', $order, [], $request);

        return $order->fresh()->load('items.ingredient');
    }

    public function deletePurchaseOrder(PurchaseOrder $order, User $user, Request $request): void
    {
        $this->branches->ensureAccess($user, $order->branch_id);

        if (! $order->status->canBeEdited()) {
            abort(422, 'طلب الشراء ده مش مسودة — مينفعش يتحذف بعد ما اتبعت.');
        }

        $order->delete();

        $this->audit->log($user, 'inventory.purchase_order.deleted', $order, [], $request);
    }

    public function sendPurchaseOrder(PurchaseOrder $order, User $user, Request $request): PurchaseOrder
    {
        $this->branches->ensureAccess($user, $order->branch_id);

        if (! $order->status->canBeSent()) {
            abort(422, 'طلب الشراء ده اتبعت قبل كده أو مش مسودة.');
        }

        $order->update(['status' => 'sent']);

        $this->audit->log($user, 'inventory.purchase_order.sent', $order, [], $request);

        return $order->fresh()->load('items.ingredient');
    }

    // ------------------------------------------------------------------
    // Receipts
    // ------------------------------------------------------------------

    /**
     * Record a receipt: one batch per item (FEFO-ready), one movement per
     * batch, and — when it belongs to a purchase order — the order's
     * received quantities and status move with it. One transaction.
     */
    public function createReceipt(array $data, User $user, Request $request): Receipt
    {
        $this->branches->ensureAccess($user, $data['branch_id']);

        $order = null;
        if (! empty($data['purchase_order_id'])) {
            $order = PurchaseOrder::findOrFail($data['purchase_order_id']);
            $this->branches->ensureAccess($user, $order->branch_id);
            if ($order->branch_id !== $data['branch_id']) {
                abort(422, 'الاستلام لازم يكون في نفس فرع طلب الشراء.');
            }
            if ($order->supplier_id !== $data['supplier_id']) {
                abort(422, 'المورّد مختلف عن مورّد طلب الشراء.');
            }
            if (! $order->status->canReceive()) {
                abort(422, 'طلب الشراء ده مش مفتوح للاستلام (حالته: '.$order->status->label().').');
            }
        }

        $receipt = DB::transaction(function () use ($data, $user, $order) {
            $receipt = Receipt::create([
                'purchase_order_id' => $order?->id,
                'supplier_id' => $data['supplier_id'],
                'branch_id' => $data['branch_id'],
                'received_by' => $user->id,
                'notes' => $data['notes'] ?? null,
            ]);

            foreach ($data['items'] as $item) {
                $batch = $this->stock->addBatch([
                    'ingredient_id' => $item['ingredient_id'],
                    'branch_id' => $data['branch_id'],
                    'supplier_id' => $data['supplier_id'],
                    'purchase_order_id' => $order?->id,
                    'receipt_id' => $receipt->id,
                    'qty' => $item['qty'],
                    'unit_cost' => $item['unit_cost'],
                    'expiry_date' => $item['expiry_date'] ?? null,
                ]);

                $receipt->items()->create([
                    'ingredient_id' => $item['ingredient_id'],
                    'batch_id' => $batch->id,
                    'qty' => $item['qty'],
                    'unit_cost' => $item['unit_cost'],
                    'expiry_date' => $item['expiry_date'] ?? null,
                ]);

                InventoryMovement::create([
                    'batch_id' => $batch->id,
                    'ingredient_id' => $item['ingredient_id'],
                    'branch_id' => $data['branch_id'],
                    'type' => MovementType::Receipt,
                    'qty' => $item['qty'],
                    'unit_cost' => $item['unit_cost'],
                    'reference_type' => 'receipt',
                    'reference_id' => (string) $receipt->id,
                    'performed_by' => $user->id,
                ]);

                if ($order !== null) {
                    $orderItem = $order->items()->where('ingredient_id', $item['ingredient_id'])->first();
                    if ($orderItem !== null) {
                        $orderItem->increment('received_qty', $item['qty']);
                    }
                }
            }

            if ($order !== null) {
                $order->refresh();
                $fullyReceived = $order->items->every(fn (PurchaseOrderItem $item) => $item->isFullyReceived());
                $order->update(['status' => $fullyReceived ? 'received' : 'partially_received']);
            }

            return $receipt;
        });

        $this->audit->log($user, 'inventory.receipt.created', $receipt, [], $request);

        return $receipt->load(['items.ingredient', 'items.batch', 'supplier', 'branch']);
    }

    /** Next PO number in the PO-#### sequence (max + 1, counting trashed rows so a deleted order's number is never reused). */
    private function nextOrderNumber(): string
    {
        $max = PurchaseOrder::withTrashed()
            ->where('number', 'like', 'PO-%')
            ->get()
            ->map(fn (PurchaseOrder $order) => (int) ltrim(substr($order->number, 3), '0'))
            ->max();

        return 'PO-'.str_pad((string) (($max ?? 1040) + 1), 4, '0', STR_PAD_LEFT);
    }
}
