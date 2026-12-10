<?php

namespace App\Enums;

/** Notification kinds — mirrors the frontend mock's MOCK_NOTIFICATIONS. */
enum NotificationType: string
{
    case Expiry = 'expiry';
    case WasteReview = 'waste_review';
    case Count = 'count';
    case LowStock = 'low_stock';
    case Receipt = 'receipt';

    public function label(): string
    {
        return match ($this) {
            self::Expiry => 'انتهاء صلاحية',
            self::WasteReview => 'مراجعة هدر',
            self::Count => 'جرد',
            self::LowStock => 'مخزون منخفض',
            self::Receipt => 'استلام',
        };
    }
}
