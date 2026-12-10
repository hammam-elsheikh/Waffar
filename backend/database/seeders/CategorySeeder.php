<?php

namespace Database\Seeders;

use App\Models\Category;
use Illuminate\Database\Seeder;

class CategorySeeder extends Seeder
{
    /** The same categories the frontend mock data uses. */
    public function run(): void
    {
        foreach (['لحوم ودواجن', 'خضار', 'ألبان وأجبان', 'بقوليات وحبوب', 'زيوت وصلصات', 'مخبوزات'] as $name) {
            Category::create(['name' => $name]);
        }
    }
}
