<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Dish waste: a wasted dish is stored as one waste record per recipe
 * line. The lines share a group id plus the menu item and the dish
 * quantity, so the list can show "N × dish" and approval acts on the
 * whole group at once. Material waste leaves all three columns null.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('waste_records', function (Blueprint $table): void {
            $table->string('menu_item_id')->nullable()->after('ingredient_id');
            $table->foreign('menu_item_id')->references('id')->on('menu_items')->restrictOnDelete();
            $table->decimal('dish_qty', 10, 3)->nullable()->after('menu_item_id');
            $table->string('group_id')->nullable()->after('dish_qty');
            $table->index('group_id');
        });
    }

    public function down(): void
    {
        Schema::table('waste_records', function (Blueprint $table): void {
            $table->dropForeign(['menu_item_id']);
            $table->dropColumn(['menu_item_id', 'dish_qty', 'group_id']);
        });
    }
};
