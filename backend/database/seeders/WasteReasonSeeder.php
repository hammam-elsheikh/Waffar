<?php

namespace Database\Seeders;

use App\Models\WasteReason;
use Illuminate\Database\Seeder;

class WasteReasonSeeder extends Seeder
{
    /** The same five reasons the frontend mock data uses, in the same order. */
    public function run(): void
    {
        $reasons = [
            ['expired', 'انتهاء الصلاحية', 1],
            ['damaged', 'تالف', 2],
            ['overproduction', 'إنتاج زائد', 3],
            ['prep_error', 'خطأ تحضير', 4],
            ['customer_return', 'مرتجع عميل', 5],
        ];

        foreach ($reasons as [$id, $label, $sortOrder]) {
            WasteReason::create(['id' => $id, 'label' => $label, 'sort_order' => $sortOrder]);
        }
    }
}
