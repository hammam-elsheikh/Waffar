<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class WasteReason extends Model
{
    use SoftDeletes;

    /** Reasons use stable string ids ('expired', 'damaged', ...) matching the frontend mock. */
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = ['id', 'label', 'sort_order'];

    protected function casts(): array
    {
        return [
            'sort_order' => 'integer',
        ];
    }

    public function wasteRecords(): HasMany
    {
        return $this->hasMany(WasteRecord::class, 'reason_id');
    }
}
