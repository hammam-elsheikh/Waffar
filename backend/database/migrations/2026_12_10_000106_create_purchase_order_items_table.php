<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('purchase_order_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('purchase_order_id')->constrained()->cascadeOnDelete();
            $table->string('ingredient_id');
            $table->foreign('ingredient_id')->references('id')->on('ingredients')->restrictOnDelete();
            $table->decimal('qty', 10, 3);
            $table->decimal('unit_cost', 10, 2);
            $table->decimal('received_qty', 10, 3)->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('purchase_order_items');
    }
};
