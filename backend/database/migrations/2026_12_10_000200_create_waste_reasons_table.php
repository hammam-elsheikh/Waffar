<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Waste reasons are a static lookup matching the frontend mock
     * (WASTE_REASONS): expired, damaged, overproduction, prep_error,
     * customer_return.
     */
    public function up(): void
    {
        Schema::create('waste_reasons', function (Blueprint $table) {
            $table->string('id')->primary();
            $table->string('label');
            $table->unsignedTinyInteger('sort_order')->default(0);
            $table->timestamps();
            $table->softDeletes();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('waste_reasons');
    }
};
