<?php

namespace Database\Seeders;

use App\Models\MenuItem;
use Illuminate\Database\Seeder;

class MenuItemSeeder extends Seeder
{
    /** The same 6 menu items the frontend mock uses (id, name, category, price). */
    public function run(): void
    {
        $items = [
            ['d-chicken-burger', 'تشيكن برجر', 'برجر', 120],
            ['d-beef-burger', 'برجر لحم', 'برجر', 150],
            ['d-shawarma', 'شاورما فراخ', 'ساندوتشات', 110],
            ['d-alfredo', 'مكرونة ألفريدو', 'مكرونة', 95],
            ['d-caesar', 'سلطة سيزار', 'سلطات', 70],
            ['d-fries', 'بطاطس مقلية', 'إضافات', 45],
        ];

        foreach ($items as [$id, $name, $category, $price]) {
            MenuItem::create([
                'id' => $id,
                'name' => $name,
                'category' => $category,
                'price' => $price,
            ]);
        }
    }
}
