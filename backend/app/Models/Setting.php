<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * One row per admin setting (Phase 5). The key is the primary key; the
 * value is stored as a string and cast by SettingService according to the
 * `type` column. Unknown keys are never stored — the known keys and their
 * defaults live in SettingService::definitions().
 */
class Setting extends Model
{
    public $incrementing = false;

    protected $primaryKey = 'key';

    protected $keyType = 'string';

    protected $fillable = ['key', 'value', 'type'];
}
