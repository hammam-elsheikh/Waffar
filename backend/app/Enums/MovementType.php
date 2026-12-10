<?php

namespace App\Enums;

/** Why stock moved. Every deduction writes one row per batch touched. */
enum MovementType: string
{
    case Receipt = 'receipt';
    case Consumption = 'consumption';
    case Waste = 'waste';
    case Adjustment = 'adjustment';
    case Count = 'count';

    public function label(): string
    {
        return match ($this) {
            self::Receipt => 'استلام',
            self::Consumption => 'استهلاك',
            self::Waste => 'هدر',
            self::Adjustment => 'تسوية',
            self::Count => 'جرد',
        };
    }
}
