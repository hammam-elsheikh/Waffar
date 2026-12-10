<?php

namespace Database\Seeders;

use App\Models\Unit;
use App\Models\UnitConversion;
use Illuminate\Database\Seeder;

class UnitSeeder extends Seeder
{
    /** The same base units the frontend mock data uses, plus conversions. */
    public function run(): void
    {
        $kg = Unit::create(['name' => 'كجم']);
        $liter = Unit::create(['name' => 'لتر']);
        $piece = Unit::create(['name' => 'قطعة']);
        $gram = Unit::create(['name' => 'جم']);
        $ml = Unit::create(['name' => 'مل']);

        UnitConversion::create(['from_unit_id' => $kg->id, 'to_unit_id' => $gram->id, 'factor' => 1000]);
        UnitConversion::create(['from_unit_id' => $gram->id, 'to_unit_id' => $kg->id, 'factor' => 0.001]);
        UnitConversion::create(['from_unit_id' => $liter->id, 'to_unit_id' => $ml->id, 'factor' => 1000]);
        UnitConversion::create(['from_unit_id' => $ml->id, 'to_unit_id' => $liter->id, 'factor' => 0.001]);
    }
}
