<?php

namespace App\Enums;

/**
 * User roles. Single source of truth for role capabilities — mirrors the
 * frontend permission matrix (utils/roles.js, utils/permissions.js).
 */
enum UserRole: string
{
    case Owner = 'owner';
    case BranchManager = 'branch_manager';
    case StoreKeeper = 'store_keeper';
    case KitchenStaff = 'kitchen_staff';
    case Admin = 'admin';

    public function label(): string
    {
        return match ($this) {
            self::Owner => 'مالك',
            self::BranchManager => 'مدير فرع',
            self::StoreKeeper => 'أمين مخزن',
            self::KitchenStaff => 'موظف مطبخ',
            self::Admin => 'مدير النظام',
        };
    }

    /** Roles that may self-register from the public register page. */
    public function isPublicRegistration(): bool
    {
        return in_array($this, [self::BranchManager, self::StoreKeeper, self::KitchenStaff], true);
    }

    /** Whether the role must belong to a branch (owner/admin have none). */
    public function requiresBranch(): bool
    {
        return $this->isPublicRegistration();
    }

    public function canAccessAllBranches(): bool
    {
        return in_array($this, [self::Owner, self::Admin], true);
    }

    /**
     * Kitchen staff never see prices or costs (spec §3.2).
     * Used by API Resources from Phase 2 onward.
     */
    public function canSeeFinancials(): bool
    {
        return $this !== self::KitchenStaff;
    }

    /**
     * Who may change inventory data (catalog, purchase orders, receipts).
     * Kitchen staff only read stock — they never create or edit records.
     */
    public function canManageInventory(): bool
    {
        return $this !== self::KitchenStaff;
    }

    /**
     * Who may review waste (approve/reject) and approve stock counts:
     * the owner and branch managers only.
     */
    public function canReview(): bool
    {
        return in_array($this, [self::Owner, self::BranchManager], true);
    }

    /** @return list<string> */
    public static function publicRegistrationValues(): array
    {
        return array_map(
            fn (self $role) => $role->value,
            array_filter(self::cases(), fn (self $role) => $role->isPublicRegistration()),
        );
    }
}
