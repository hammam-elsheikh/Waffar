<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Append-only variance record — one row per count item, written once at
 * approval time. No soft deletes, no updates (like audit_logs).
 */
class VarianceSnapshot extends Model
{
    /** Append-only: no updated_at, rows are never modified by the app. */
    public $timestamps = false;

    /**
     * A count whose counted quantity differs from the theoretical stock by
     * more than this fraction (3%, spec §11) is flagged for review.
     */
    public const TOLERANCE = 0.03;

    protected $fillable = [
        'stock_count_id', 'ingredient_id', 'theoretical_qty', 'counted_qty',
        'difference', 'difference_pct', 'exceeds_tolerance',
    ];

    protected function casts(): array
    {
        return [
            'theoretical_qty' => 'float',
            'counted_qty' => 'float',
            'difference' => 'float',
            'difference_pct' => 'float',
            'exceeds_tolerance' => 'boolean',
            'created_at' => 'datetime',
        ];
    }

    /**
     * Pure variance math: difference = counted − theoretical; the
     * percentage is against the theoretical stock (null when there is no
     * theoretical stock to compare against); the tolerance flag trips
     * past 3% in either direction. The tolerance comes from the admin
     * settings store (SettingService) with this constant as the default.
     *
     * @return array{difference: float, difference_pct: float|null, exceeds_tolerance: bool}
     */
    public static function calculate(float $theoretical, float $counted, ?float $tolerance = null): array
    {
        $difference = round($counted - $theoretical, 3);
        $tolerance ??= self::TOLERANCE;

        if ($theoretical > 0) {
            $ratio = $difference / $theoretical;

            return [
                'difference' => $difference,
                'difference_pct' => round($ratio * 100, 2),
                'exceeds_tolerance' => abs($ratio) > $tolerance,
            ];
        }

        return [
            'difference' => $difference,
            'difference_pct' => null,
            'exceeds_tolerance' => $difference != 0,
        ];
    }

    public function stockCount(): BelongsTo
    {
        return $this->belongsTo(StockCount::class, 'stock_count_id');
    }

    public function ingredient(): BelongsTo
    {
        return $this->belongsTo(Ingredient::class);
    }
}
