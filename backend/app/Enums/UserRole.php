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

    /**
     * Menu items and recipes: owner and branch managers manage them
     * (matrix MENU_ITEMS: FULL, FULL, NONE, VIEW, NONE). Kitchen staff
     * may view menu names only — never prices.
     */
    public function canManageMenu(): bool
    {
        return in_array($this, [self::Owner, self::BranchManager], true);
    }

    public function canViewMenu(): bool
    {
        return in_array($this, [self::Owner, self::BranchManager, self::KitchenStaff], true);
    }

    /**
     * Sales entry: branch managers only (matrix SALES: VIEW, FULL, NONE,
     * NONE, NONE). The owner reads sales; the keeper and kitchen staff
     * do not touch them.
     */
    public function canManageSales(): bool
    {
        return $this === self::BranchManager;
    }

    public function canViewSales(): bool
    {
        return in_array($this, [self::Owner, self::BranchManager], true);
    }

    /** Reports: owner, branch managers and store keepers (no kitchen). */
    public function canViewReports(): bool
    {
        return in_array($this, [self::Owner, self::BranchManager, self::StoreKeeper], true);
    }

    /** Admin pages (users, branches, settings, audit log): owner + admin. */
    public function canManageAdmin(): bool
    {
        return in_array($this, [self::Owner, self::Admin], true);
    }

    /**
     * Admin pages, read-only: owner + admin + branch manager. The permission
     * matrix gives manager VIEW on USERS, BRANCHES, SETTINGS and AUDIT_LOG;
     * reads are branch-scoped for managers (see BranchScope).
     */
    public function canViewAdmin(): bool
    {
        return in_array($this, [self::Owner, self::Admin, self::BranchManager], true);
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
