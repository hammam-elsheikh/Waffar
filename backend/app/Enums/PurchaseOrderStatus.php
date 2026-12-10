<?php

namespace App\Enums;

/** Lifecycle of a purchase order. */
enum PurchaseOrderStatus: string
{
    case Draft = 'draft';
    case Sent = 'sent';
    case PartiallyReceived = 'partially_received';
    case Received = 'received';
    case Cancelled = 'cancelled';

    public function label(): string
    {
        return match ($this) {
            self::Draft => 'مسودة',
            self::Sent => 'مُرسل',
            self::PartiallyReceived => 'استلام جزئي',
            self::Received => 'مستلم بالكامل',
            self::Cancelled => 'ملغي',
        };
    }

    /** Only a draft can be sent to the supplier or edited. */
    public function canBeSent(): bool
    {
        return $this === self::Draft;
    }

    public function canBeEdited(): bool
    {
        return $this === self::Draft;
    }

    /** A receipt may only be recorded against an open order. */
    public function canReceive(): bool
    {
        return in_array($this, [self::Sent, self::PartiallyReceived], true);
    }
}
