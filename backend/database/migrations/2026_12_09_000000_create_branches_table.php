<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Branches use stable string ids ('br-tanta', 'br-mahalla') — the same
     * ids the frontend mock data uses, so the API and the mock agree.
     */
    public function up(): void
    {
        Schema::create('branches', function (Blueprint $table) {
            $table->string('id')->primary();
            $table->string('name');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('branches');
    }
};
