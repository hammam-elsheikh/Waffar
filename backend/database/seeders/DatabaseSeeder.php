<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            BranchSeeder::class,
            UserSeeder::class,
            InvitationSeeder::class,
            CategorySeeder::class,
            UnitSeeder::class,
            SupplierSeeder::class,
            IngredientSeeder::class,
            PurchaseOrderSeeder::class,
            InventorySeeder::class,
            WasteReasonSeeder::class,
            WasteRecordSeeder::class,
            StockCountSeeder::class,
            MenuItemSeeder::class,
            RecipeSeeder::class,
            SalesRecordSeeder::class,
            NotificationSeeder::class,
        ]);
    }
}
