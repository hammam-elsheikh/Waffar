<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Waste records. unit_cost is the FEFO cost at log time and
     * gross_value = qty × unit_cost is stored (it decides the approval
     * threshold). Stock is deducted only when the record becomes
     * approved — at log time for small waste, at review time for waste
     * over the limit — and deducted_at marks when that happened.
     * Rejected records deduct nothing.
     */
    public function up(): void
    {
        Schema::create('waste_records', function (Blueprint $table) {
            $table->string('id')->primary();
            $table->string('branch_id');
            $table->foreign('branch_id')->references('id')->on('branches')->restrictOnDelete();
            $table->string('ingredient_id');
            $table->foreign('ingredient_id')->references('id')->on('ingredients')->restrictOnDelete();
            $table->string('reason_id');
            $table->foreign('reason_id')->references('id')->on('waste_reasons')->restrictOnDelete();
            $table->decimal('qty', 10, 3);
            $table->decimal('unit_cost', 10, 2);
            $table->decimal('gross_value', 10, 2);
            $table->string('status')->default('pending');
            $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->text('review_notes')->nullable();
            $table->timestamp('deducted_at')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->softDeletes();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('waste_records');
    }
};
