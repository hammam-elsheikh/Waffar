<?php

namespace Database\Seeders;

use App\Models\Supplier;
use Illuminate\Database\Seeder;

class SupplierSeeder extends Seeder
{
    /** The same four suppliers the frontend mock data uses. */
    public function run(): void
    {
        Supplier::create([
            'id' => 's-nile',
            'name' => 'شركة النيل للتوريدات',
            'phone' => '01012345678',
            'email' => 'sales@nile-supply.example',
        ]);
        Supplier::create([
            'id' => 's-delta',
            'name' => 'مزارع الدلتا للخضار',
            'phone' => '01023456789',
            'email' => 'orders@delta-farms.example',
        ]);
        Supplier::create([
            'id' => 's-rif',
            'name' => 'ألبان الريف',
            'phone' => '01034567890',
            'email' => 'info@rif-dairy.example',
        ]);
        Supplier::create([
            'id' => 's-nour',
            'name' => 'مخابز النور',
            'phone' => '01045678901',
            'email' => 'bakery@nour.example',
        ]);
    }
}
