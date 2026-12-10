<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Ingredients use stable string ids ('m-chicken', ...) — the same ids
     * the frontend mock data uses, so the API and the mock agree.
     * default_unit_cost is the reference cost; each batch carries its own
     * actual cost (receipts may differ).
     */
    public function up(): void
    {
        Schema::create('ingredients', function (Blueprint $table) {
            $table->string('id')->primary();
            $table->string('name');
            $table->foreignId('category_id')->constrained()->restrictOnDelete();
            $table->foreignId('base_unit_id')->constrained('units')->restrictOnDelete();
            $table->decimal('par_level', 10, 3);
            $table->decimal('default_unit_cost', 10, 2);
            $table->timestamps();
            $table->softDeletes();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ingredients');
    }
};
