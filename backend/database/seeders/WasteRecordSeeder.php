<?php

namespace Database\Seeders;

use App\Enums\WasteStatus;
use App\Models\User;
use App\Models\WasteRecord;
use Carbon\Carbon;
use Illuminate\Database\Seeder;

class WasteRecordSeeder extends Seeder
{
    /**
     * The same 19 waste records the frontend mock data uses, with the same
     * ids, branches, materials, quantities, costs, reasons and statuses
     * (w-07 is the only pending one — 5 kg beef, 1,600 EGP). Total
     * 14,090 EGP. Dates are relative to "now", like the mock's daysAgo().
     *
     * These are history: the seeded batches already hold the post-waste
     * stock, so approved records get deducted_at set but no movements are
     * written here. New records logged through the API deduct live.
     */
    public function run(): void
    {
        $keeper = User::where('email', 'keeper@waffer.test')->firstOrFail();
        $kitchen = User::where('email', 'kitchen@waffer.test')->firstOrFail();

        // [id, branch, material, qty, unitCost, reason, daysAgo, hoursAgo, recordedBy, status]
        $records = [
            ['w-01', 'br-tanta', 'm-chicken', 7, 180, 'expired', 2, 0, $keeper, WasteStatus::Approved],
            ['w-02', 'br-tanta', 'm-milk', 20, 30, 'expired', 4, 0, $keeper, WasteStatus::Approved],
            ['w-03', 'br-tanta', 'm-tomato', 40, 18, 'expired', 6, 0, $kitchen, WasteStatus::Approved],
            ['w-04', 'br-tanta', 'm-bun', 150, 4, 'expired', 8, 0, $keeper, WasteStatus::Approved],
            ['w-05', 'br-tanta', 'm-mozzarella', 6, 240, 'expired', 10, 0, $kitchen, WasteStatus::Approved],
            ['w-06', 'br-tanta', 'm-potato', 90, 12, 'expired', 12, 0, $keeper, WasteStatus::Approved],
            ['w-07', 'br-tanta', 'm-beef', 5, 320, 'damaged', 1, 0, $keeper, WasteStatus::Pending],
            ['w-08', 'br-tanta', 'm-chicken', 4, 180, 'damaged', 3, 0, $kitchen, WasteStatus::Approved],
            ['w-09', 'br-tanta', 'm-rice', 10, 55, 'damaged', 5, 0, $keeper, WasteStatus::Approved],
            ['w-10', 'br-tanta', 'm-egg', 120, 5, 'damaged', 7, 0, $keeper, WasteStatus::Approved],
            ['w-11', 'br-tanta', 'm-flour', 25, 22, 'prep_error', 0, 5, $kitchen, WasteStatus::Approved],
            ['w-12', 'br-tanta', 'm-oil', 8, 85, 'prep_error', 1, 2, $kitchen, WasteStatus::Approved],
            ['w-13', 'br-tanta', 'm-tomato', 30, 18, 'prep_error', 2, 4, $kitchen, WasteStatus::Approved],
            ['w-14', 'br-tanta', 'm-onion', 20, 15, 'prep_error', 3, 0, $kitchen, WasteStatus::Approved],
            ['w-15', 'br-tanta', 'm-mozzarella', 3, 240, 'prep_error', 4, 0, $kitchen, WasteStatus::Approved],
            ['w-16', 'br-tanta', 'm-milk', 8, 30, 'prep_error', 5, 0, $kitchen, WasteStatus::Approved],
            ['w-17', 'br-mahalla', 'm-chicken', 6, 180, 'expired', 3, 0, $keeper, WasteStatus::Approved],
            ['w-18', 'br-mahalla', 'm-tomato', 25, 18, 'damaged', 6, 0, $keeper, WasteStatus::Approved],
            ['w-19', 'br-mahalla', 'm-milk', 12, 30, 'expired', 9, 0, $keeper, WasteStatus::Approved],
        ];

        foreach ($records as [$id, $branchId, $ingredientId, $qty, $unitCost, $reasonId, $days, $hours, $recordedBy, $status]) {
            $date = Carbon::now()->subDays($days)->subHours($hours);
            // "Today" records (days = 0) must stay today even when seeding
            // runs in the small hours and subHours crosses midnight.
            if ($days === 0 && ! $date->isToday()) {
                $date = Carbon::today();
            }

            WasteRecord::create([
                'id' => $id,
                'branch_id' => $branchId,
                'ingredient_id' => $ingredientId,
                'reason_id' => $reasonId,
                'qty' => $qty,
                'unit_cost' => $unitCost,
                'gross_value' => round($qty * $unitCost, 2),
                'status' => $status,
                'recorded_by' => $recordedBy->id,
                'deducted_at' => $status === WasteStatus::Approved ? $date : null,
                'created_at' => $date,
                'updated_at' => $date,
            ]);
        }
    }
}
