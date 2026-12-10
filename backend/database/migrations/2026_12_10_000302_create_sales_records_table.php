<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Sales do NOT deduct stock (Phase 4 boundary — see README): a sale
        // records its price and dish-cost snapshot; the variance report
        // compares theoretical consumption (sales x recipes) against actual
        // stock. The unique key is the spec's duplicate definition: same
        // branch + menu item + day + quantity.
        Schema::create('sales_records', function (Blueprint $table): void {
            $table->id();
            $table->string('branch_id');
            $table->foreign('branch_id')->references('id')->on('branches');
            $table->string('menu_item_id');
            $table->foreign('menu_item_id')->references('id')->on('menu_items');
            $table->foreignId('recipe_id')->nullable()->constrained('recipes')->nullOnDelete();
            $table->decimal('qty', 10, 3);
            $table->decimal('unit_price', 10, 2);
            $table->decimal('unit_cost', 10, 2);
            $table->decimal('total_price', 10, 2);
            $table->decimal('total_cost', 10, 2);
            $table->date('sold_on');
            $table->foreignId('recorded_by')->constrained('users');
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['branch_id', 'menu_item_id', 'sold_on', 'qty'], 'sales_unique_entry');
            $table->index(['branch_id', 'sold_on']);
            $table->index(['menu_item_id', 'sold_on']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sales_records');
    }
};
