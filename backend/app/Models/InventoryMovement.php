<?php

namespace App\Models;

use App\Enums\MovementType;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Append-only movement log — no soft deletes, no updates. Every stock
 * change writes one row per batch touched.
 */
class InventoryMovement extends Model
{
    protected $fillable = [
        'batch_id', 'ingredient_id', 'branch_id', 'type', 'qty', 'unit_cost',
        'reference_type', 'reference_id', 'performed_by', 'notes',
    ];

    protected function casts(): array
    {
        return [
            'type' => MovementType::class,
            'qty' => 'float',
            'unit_cost' => 'float',
        ];
    }

    public function batch(): BelongsTo
    {
        return $this->belongsTo(InventoryBatch::class, 'batch_id');
    }

    public function ingredient(): BelongsTo
    {
        return $this->belongsTo(Ingredient::class);
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function performedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'performed_by');
    }
}
