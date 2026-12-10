<?php

namespace App\Models;

use App\Enums\CountStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class StockCount extends Model
{
    use SoftDeletes;

    /** Counts use stable string ids ('sc-88', ...) matching the frontend mock. */
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id', 'number', 'branch_id', 'status', 'created_by', 'submitted_at',
        'approved_by', 'approved_at',
    ];

    protected function casts(): array
    {
        return [
            'status' => CountStatus::class,
            'submitted_at' => 'datetime',
            'approved_at' => 'datetime',
        ];
    }

    public function isApproved(): bool
    {
        return $this->status === CountStatus::Approved;
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(StockCountItem::class);
    }

    public function snapshots(): HasMany
    {
        return $this->hasMany(VarianceSnapshot::class);
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function approvedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }
}
