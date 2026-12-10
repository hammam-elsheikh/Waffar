<?php

namespace Database\Seeders;

use App\Enums\MovementType;
use App\Models\InventoryBatch;
use App\Models\InventoryMovement;
use Carbon\Carbon;
use Illuminate\Database\Seeder;

class InventorySeeder extends Seeder
{
    /**
     * The same 21 batches the frontend mock data uses, with the same ids,
     * quantities and costs — so the API reports the same totals the mock
     * shows today (Tanta 18,610 EGP, all branches 29,692 EGP).
     * Expiry dates are relative to "now", like the mock's daysFromNow().
     * Each batch also gets an opening-balance receipt movement, so the
     * movement log starts from real stock instead of an empty history.
     */
    public function run(): void
    {
        $batches = [
            // --- Tanta ---
            ['b-01', 'm-chicken', 'br-tanta', 12, 180, 2, 's-nile'],
            ['b-02', 'm-chicken', 'br-tanta', 18, 175, 6, 's-nile'],
            ['b-03', 'm-beef', 'br-tanta', 14, 320, 4, 's-nile'],
            ['b-04', 'm-tomato', 'br-tanta', 22, 18, 5, 's-delta'],
            ['b-05', 'm-onion', 'br-tanta', 26, 15, 12, 's-delta'],
            ['b-06', 'm-potato', 'br-tanta', 34, 12, 18, 's-delta'],
            ['b-07', 'm-mozzarella', 'br-tanta', 9, 240, 7, 's-rif'],
            ['b-08', 'm-milk', 'br-tanta', 8, 30, 3, 's-rif'],
            ['b-09', 'm-rice', 'br-tanta', 42, 55, 60, 's-nile'],
            ['b-10', 'm-flour', 'br-tanta', 28, 22, 45, 's-nile'],
            ['b-11', 'm-oil', 'br-tanta', 16, 85, 90, 's-nile'],
            ['b-12', 'm-bun', 'br-tanta', 60, 4, 9, 's-nour'],
            ['b-13', 'm-egg', 'br-tanta', 140, 5, 14, 's-rif'],
            // --- Mahalla ---
            ['b-21', 'm-chicken', 'br-mahalla', 16, 180, 4, 's-nile'],
            ['b-22', 'm-beef', 'br-mahalla', 11, 320, 6, 's-nile'],
            ['b-23', 'm-tomato', 'br-mahalla', 28, 18, 8, 's-delta'],
            ['b-24', 'm-milk', 'br-mahalla', 12, 30, 5, 's-rif'],
            ['b-25', 'm-rice', 'br-mahalla', 36, 55, 55, 's-nile'],
            ['b-26', 'm-bun', 'br-mahalla', 90, 4, 11, 's-nour'],
            ['b-27', 'm-potato', 'br-mahalla', 24, 12, 15, 's-delta'],
            ['b-28', 'm-oil', 'br-mahalla', 14, 85, 80, 's-nile'],
        ];

        foreach ($batches as [$id, $ingredientId, $branchId, $qty, $unitCost, $expiresInDays, $supplierId]) {
            $batch = InventoryBatch::create([
                'id' => $id,
                'ingredient_id' => $ingredientId,
                'branch_id' => $branchId,
                'supplier_id' => $supplierId,
                'qty_received' => $qty,
                'qty_remaining' => $qty,
                'unit_cost' => $unitCost,
                'expiry_date' => Carbon::today()->addDays($expiresInDays),
                'received_at' => Carbon::now()->subDays(2),
            ]);

            InventoryMovement::create([
                'batch_id' => $batch->id,
                'ingredient_id' => $ingredientId,
                'branch_id' => $branchId,
                'type' => MovementType::Receipt,
                'qty' => $qty,
                'unit_cost' => $unitCost,
                'reference_type' => 'opening-balance',
                'reference_id' => null,
                'performed_by' => null,
                'notes' => 'رصيد افتتاحي',
            ]);
        }
    }
}
