<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * The original audit_logs migration typed subject_id as an integer,
     * but subjects can have string ids ('m-chicken', 'w-20', 'sc-89').
     * On SQLite that went unnoticed (typeless); on MySQL it broke every
     * audit write for a string-id subject with a 500. This converts the
     * column for databases that already ran the original migration.
     * Fresh installs get the string column from the original migration.
     */
    public function up(): void
    {
        if (DB::getDriverName() !== 'mysql') {
            return;
        }

        DB::statement('ALTER TABLE audit_logs MODIFY subject_id VARCHAR(255) NULL');
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'mysql') {
            return;
        }

        DB::statement('ALTER TABLE audit_logs MODIFY subject_id BIGINT UNSIGNED NULL');
    }
};
