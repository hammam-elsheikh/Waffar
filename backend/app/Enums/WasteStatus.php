<?php

namespace App\Enums;

/** Lifecycle of a waste record. */
enum WasteStatus: string
{
    case Pending = 'pending';
    case Approved = 'approved';
    case Rejected = 'rejected';

    public function label(): string
    {
        return match ($this) {
            self::Pending => 'مستني مراجعة',
            self::Approved => 'معتمد',
            self::Rejected => 'مرفوض',
        };
    }

    /** Only a pending record can be approved or rejected. */
    public function canBeReviewed(): bool
    {
        return $this === self::Pending;
    }
}
