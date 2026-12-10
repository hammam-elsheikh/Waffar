<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class InventoryBatch extends Model
{
    use SoftDeletes;

    /** Batches use stable string ids ('b-01', ...) in seeds; API-created batches get one. */
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id', 'ingredient_id', 'branch_id', 'supplier_id', 'purchase_order_id',
        'receipt_id', 'qty_received', 'qty_remaining', 'unit_cost',
        'expiry_date', 'received_at',
    ];

    protected function casts(): array
    {
        return [
            'qty_received' => 'float',
            'qty_remaining' => 'float',
            'unit_cost' => 'float',
            'expiry_date' => 'date',
            'received_at' => 'datetime',
        ];
    }

    public function ingredient(): BelongsTo
    {
        return $this->belongsTo(Ingredient::class);
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    public function purchaseOrder(): BelongsTo
    {
        return $this->belongsTo(PurchaseOrder::class);
    }

    public function receipt(): BelongsTo
    {
        return $this->belongsTo(Receipt::class);
    }

    public function movements(): HasMany
    {
        return $this->hasMany(InventoryMovement::class, 'batch_id');
    }

    public function isDepleted(): bool
    {
        return $this->qty_remaining <= 0;
    }
}
