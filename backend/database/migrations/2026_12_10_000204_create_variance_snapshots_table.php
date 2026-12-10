<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Append-only variance record (like audit_logs, no soft deletes, no
     * updates): one row per count item, written once at approval time.
     * difference = counted − theoretical; difference_pct is against the
     * theoretical stock; exceeds_tolerance flags past-3% variances.
     */
    public function up(): void
    {
        Schema::create('variance_snapshots', function (Blueprint $table) {
            $table->id();
            $table->string('stock_count_id');
            $table->foreign('stock_count_id')->references('id')->on('stock_counts')->cascadeOnDelete();
            $table->string('ingredient_id');
            $table->foreign('ingredient_id')->references('id')->on('ingredients')->restrictOnDelete();
            $table->decimal('theoretical_qty', 10, 3);
            $table->decimal('counted_qty', 10, 3);
            $table->decimal('difference', 10, 3);
            $table->decimal('difference_pct', 10, 2)->nullable();
            $table->boolean('exceeds_tolerance')->default(false);
            $table->timestamp('created_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('variance_snapshots');
    }
};
