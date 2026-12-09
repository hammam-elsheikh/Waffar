<?php

namespace Database\Seeders;

use App\Models\Branch;
use Illuminate\Database\Seeder;

class BranchSeeder extends Seeder
{
    public function run(): void
    {
        Branch::create(['id' => 'br-tanta', 'name' => 'فرع طنطا']);
        Branch::create(['id' => 'br-mahalla', 'name' => 'فرع المحلة الكبرى']);
    }
}
