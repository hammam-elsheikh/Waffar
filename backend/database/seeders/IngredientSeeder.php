<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\Ingredient;
use App\Models\Unit;
use Illuminate\Database\Seeder;

class IngredientSeeder extends Seeder
{
    /** The same 12 materials the frontend mock data uses, with the same ids. */
    public function run(): void
    {
        $categoryId = fn (string $name) => Category::where('name', $name)->firstOrFail()->id;
        $unitId = fn (string $name) => Unit::where('name', $name)->firstOrFail()->id;

        $materials = [
            ['m-chicken', 'دجاج صدور', 'لحوم ودواجن', 'كجم', 20, 180],
            ['m-beef', 'لحم بقري مفروم', 'لحوم ودواجن', 'كجم', 10, 320],
            ['m-tomato', 'طماطم', 'خضار', 'كجم', 20, 18],
            ['m-onion', 'بصل', 'خضار', 'كجم', 20, 15],
            ['m-potato', 'بطاطس', 'خضار', 'كجم', 30, 12],
            ['m-mozzarella', 'جبنة موزاريلا', 'ألبان وأجبان', 'كجم', 10, 240],
            ['m-milk', 'لبن', 'ألبان وأجبان', 'لتر', 10, 30],
            ['m-rice', 'أرز بسمتي', 'بقوليات وحبوب', 'كجم', 40, 55],
            ['m-flour', 'دقيق', 'بقوليات وحبوب', 'كجم', 25, 22],
            ['m-oil', 'زيت دوار الشمس', 'زيوت وصلصات', 'لتر', 15, 85],
            ['m-bun', 'خبز برجر', 'مخبوزات', 'قطعة', 100, 4],
            ['m-egg', 'بيض', 'ألبان وأجبان', 'قطعة', 120, 5],
        ];

        foreach ($materials as [$id, $name, $category, $unit, $parLevel, $unitCost]) {
            Ingredient::create([
                'id' => $id,
                'name' => $name,
                'category_id' => $categoryId($category),
                'base_unit_id' => $unitId($unit),
                'par_level' => $parLevel,
                'default_unit_cost' => $unitCost,
            ]);
        }
    }
}
