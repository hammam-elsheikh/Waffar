<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Notifications are append-only history; "read" is a timestamp,
        // not a delete. `audience` is the JSON list of roles that may see
        // the notification (role-aware listing, spec §3.2 safe: kitchen
        // never appears in the audience of a notification whose body
        // carries prices).
        Schema::create('notifications', function (Blueprint $table): void {
            $table->id();
            $table->string('branch_id');
            $table->foreign('branch_id')->references('id')->on('branches');
            $table->string('type');
            $table->string('title');
            $table->text('body');
            $table->string('link')->nullable();
            $table->json('audience');
            $table->timestamp('read_at')->nullable();
            $table->timestamps();

            $table->index(['branch_id', 'read_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('notifications');
    }
};
