<?php

namespace Database\Seeders;

use App\Enums\CountStatus;
use App\Models\StockCount;
use App\Models\User;
use App\Models\VarianceSnapshot;
use Carbon\Carbon;
use Illuminate\Database\Seeder;

class StockCountSeeder extends Seeder
{
    /**
     * The same three counts the frontend mock data uses (SC-86, SC-87,
     * SC-88) with the same branches, statuses and total differences.
     * The mock has no item detail, so the items below are chosen so the
     * totals match exactly: counted − theoretical sums to −3.2 kg for
     * SC-88, −1.1 kg for SC-87 and +0.8 kg for SC-86.
     *
     * Theoretical quantities are the seeded on-hand stock (InventorySeeder).
     * SC-87 is approved, so its snapshots are stored and its counted
     * quantities equal the current stock — the adjustment is already
     * reflected in the seeded batches. SC-88 and SC-86 are pending, so
     * their theoretical quantities are filled at approval time and their
     * totals are live previews until then.
     */
    public function run(): void
    {
        $keeper = User::where('email', 'keeper@waffer.test')->firstOrFail();
        $manager = User::where('email', 'manager@waffer.test')->firstOrFail();

        // --- SC-88: Tanta, pending approval, 5 items, total −3.2 kg ---
        $sc88 = StockCount::create([
            'id' => 'sc-88',
            'number' => 'SC-88',
            'branch_id' => 'br-tanta',
            'status' => CountStatus::PendingApproval,
            'created_by' => $keeper->id,
            'submitted_at' => Carbon::now()->subHours(3),
            'created_at' => Carbon::now()->subHours(3),
            'updated_at' => Carbon::now()->subHours(3),
        ]);
        foreach ([
            ['m-chicken', 28],
            ['m-tomato', 21.5],
            ['m-milk', 7.5],
            ['m-rice', 41.8],
            ['m-bun', 60],
        ] as [$ingredientId, $countedQty]) {
            $sc88->items()->create(['ingredient_id' => $ingredientId, 'counted_qty' => $countedQty]);
        }

        // --- SC-87: Tanta, approved, 8 items, total −1.1 kg ---
        $sc87Date = Carbon::now()->subDay();
        $sc87 = StockCount::create([
            'id' => 'sc-87',
            'number' => 'SC-87',
            'branch_id' => 'br-tanta',
            'status' => CountStatus::Approved,
            'created_by' => $keeper->id,
            'submitted_at' => $sc87Date,
            'approved_by' => $manager->id,
            'approved_at' => $sc87Date->copy()->addHour(),
            'created_at' => $sc87Date,
            'updated_at' => $sc87Date->copy()->addHour(),
        ]);
        foreach ([
            // [ingredient, theoretical, counted]
            ['m-chicken', 30.5, 30],
            ['m-beef', 14.3, 14],
            ['m-tomato', 22.1, 22],
            ['m-onion', 26.2, 26],
            ['m-potato', 34, 34],
            ['m-mozzarella', 9, 9],
            ['m-milk', 8, 8],
            ['m-rice', 42, 42],
        ] as [$ingredientId, $theoretical, $counted]) {
            $sc87->items()->create([
                'ingredient_id' => $ingredientId,
                'counted_qty' => $counted,
                'theoretical_qty' => $theoretical,
            ]);

            $variance = VarianceSnapshot::calculate($theoretical, $counted);
            VarianceSnapshot::create([
                'stock_count_id' => $sc87->id,
                'ingredient_id' => $ingredientId,
                'theoretical_qty' => $theoretical,
                'counted_qty' => $counted,
                'difference' => $variance['difference'],
                'difference_pct' => $variance['difference_pct'],
                'exceeds_tolerance' => $variance['exceeds_tolerance'],
                'created_at' => $sc87Date->copy()->addHour(),
            ]);
        }

        // --- SC-86: Mahalla, pending approval, 4 items, total +0.8 kg ---
        $sc86 = StockCount::create([
            'id' => 'sc-86',
            'number' => 'SC-86',
            'branch_id' => 'br-mahalla',
            'status' => CountStatus::PendingApproval,
            'created_by' => $keeper->id,
            'submitted_at' => Carbon::now()->subHours(6),
            'created_at' => Carbon::now()->subHours(6),
            'updated_at' => Carbon::now()->subHours(6),
        ]);
        foreach ([
            ['m-chicken', 16.5],
            ['m-tomato', 28.2],
            ['m-milk', 12.1],
            ['m-rice', 36],
        ] as [$ingredientId, $countedQty]) {
            $sc86->items()->create(['ingredient_id' => $ingredientId, 'counted_qty' => $countedQty]);
        }
    }
}
