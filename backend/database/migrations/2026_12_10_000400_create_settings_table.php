<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Key/value settings store for the admin settings page (Phase 5).
     * Values are stored as strings with a type column; the known keys and
     * their code defaults live in SettingService::definitions() — the
     * constants (WasteRecord::AUTO_APPROVE_LIMIT, VarianceSnapshot::TOLERANCE,
     * config('session.lifetime')) stay the single source of defaults.
     */
    public function up(): void
    {
        Schema::create('settings', function (Blueprint $table) {
            $table->string('key')->primary();
            $table->string('value');
            $table->string('type')->default('string');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('settings');
    }
};
