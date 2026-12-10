<?php

namespace Database\Seeders;

use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use Carbon\Carbon;
use Illuminate\Database\Seeder;

class PurchaseOrderSeeder extends Seeder
{
    /** The same four purchase orders the frontend mock data uses. */
    public function run(): void
    {
        $orders = [
            [
                'number' => 'PO-1041', 'supplier_id' => 's-nile', 'branch_id' => 'br-tanta',
                'status' => 'sent', 'expected_in_days' => 1,
                'items' => [
                    ['m-chicken', 30, 180],
                    ['m-beef', 15, 320],
                ],
            ],
            [
                'number' => 'PO-1040', 'supplier_id' => 's-delta', 'branch_id' => 'br-tanta',
                'status' => 'partially_received', 'expected_in_days' => 0,
                'items' => [
                    // Half of each line already received (see received_qty).
                    ['m-tomato', 40, 18, 20],
                    ['m-onion', 25, 15, 10],
                ],
            ],
            [
                'number' => 'PO-1039', 'supplier_id' => 's-rif', 'branch_id' => 'br-mahalla',
                'status' => 'sent', 'expected_in_days' => 2,
                'items' => [
                    ['m-milk', 20, 30],
                    ['m-mozzarella', 8, 240],
                ],
            ],
            [
                'number' => 'PO-1038', 'supplier_id' => 's-nour', 'branch_id' => 'br-tanta',
                'status' => 'draft', 'expected_in_days' => 3,
                'items' => [
                    ['m-bun', 200, 4],
                ],
            ],
        ];

        foreach ($orders as $orderData) {
            $order = PurchaseOrder::create([
                'number' => $orderData['number'],
                'supplier_id' => $orderData['supplier_id'],
                'branch_id' => $orderData['branch_id'],
                'status' => $orderData['status'],
                'expected_date' => Carbon::today()->addDays($orderData['expected_in_days']),
            ]);

            foreach ($orderData['items'] as $item) {
                [$ingredientId, $qty, $unitCost] = $item;
                $receivedQty = $item[3] ?? 0;

                PurchaseOrderItem::create([
                    'purchase_order_id' => $order->id,
                    'ingredient_id' => $ingredientId,
                    'qty' => $qty,
                    'unit_cost' => $unitCost,
                    'received_qty' => $receivedQty,
                ]);
            }
        }
    }
}
