<?php

namespace App\Enums;

/** Lifecycle of a stock count. */
enum CountStatus: string
{
    case Draft = 'draft';
    case PendingApproval = 'pending_approval';
    case Approved = 'approved';

    public function label(): string
    {
        return match ($this) {
            self::Draft => 'مسودة',
            self::PendingApproval => 'مستني اعتماد',
            self::Approved => 'معتمد',
        };
    }

    /** Only a draft can be edited, deleted or submitted. */
    public function canBeEdited(): bool
    {
        return $this === self::Draft;
    }

    public function canBeSubmitted(): bool
    {
        return $this === self::Draft;
    }

    /** Only a submitted count can be approved — approval moves stock. */
    public function canBeApproved(): bool
    {
        return $this === self::PendingApproval;
    }
}
