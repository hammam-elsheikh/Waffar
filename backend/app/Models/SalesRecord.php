<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class SalesRecord extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'branch_id', 'menu_item_id', 'recipe_id', 'qty', 'unit_price',
        'unit_cost', 'total_price', 'total_cost', 'sold_on', 'recorded_by',
    ];

    protected function casts(): array
    {
        return [
            'qty' => 'float',
            'unit_price' => 'float',
            'unit_cost' => 'float',
            'total_price' => 'float',
            'total_cost' => 'float',
            // Store as a pure date ('Y-m-d'): the plain `date` cast
            // serializes to 'Y-m-d H:i:s', which SQLite keeps verbatim in
            // a date column while MySQL coerces it — a silent divergence.
            'sold_on' => 'date:Y-m-d',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function menuItem(): BelongsTo
    {
        return $this->belongsTo(MenuItem::class);
    }

    public function recipe(): BelongsTo
    {
        return $this->belongsTo(Recipe::class);
    }

    public function recordedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }

    /** A duplicate is the same branch + menu item + day + quantity. */
    public static function existsDuplicate(string $branchId, string $menuItemId, string $soldOn, float $qty): bool
    {
        return static::query()
            ->where('branch_id', $branchId)
            ->where('menu_item_id', $menuItemId)
            ->whereDate('sold_on', $soldOn)
            ->where('qty', $qty)
            ->exists();
    }
}
