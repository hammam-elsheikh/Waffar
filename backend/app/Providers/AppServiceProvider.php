<?php

namespace App\Providers;

use App\Models\User;
use App\Services\SettingService;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // The admin settings store can override the session lifetime
        // (default: config('session.lifetime'), 480 minutes). Guarded so
        // artisan commands never fail when the table doesn't exist yet.
        try {
            config(['session.lifetime' => app(SettingService::class)->sessionLifetimeMinutes()]);
        } catch (\Throwable) {
            // Keep the config value.
        }

        // Inventory writes (catalog, purchase orders, receipts) are for
        // everyone except kitchen staff, who only read stock.
        Gate::define('inventory.manage', fn (User $user) => $user->role->canManageInventory());

        // Waste review (approve/reject) and stock-count approval are for
        // the owner and branch managers only.
        Gate::define('waste.review', fn (User $user) => $user->role->canReview());
        Gate::define('count.approve', fn (User $user) => $user->role->canReview());

        // Menu items and recipes: owner and branch managers manage them;
        // kitchen staff may view menu names only (never prices).
        Gate::define('menu.manage', fn (User $user) => $user->role->canManageMenu());
        Gate::define('menu.view', fn (User $user) => $user->role->canViewMenu());

        // Sales entry is branch managers only; the owner reads sales.
        Gate::define('sales.manage', fn (User $user) => $user->role->canManageSales());
        Gate::define('sales.view', fn (User $user) => $user->role->canViewSales());

        // Reports: owner, branch managers and store keepers (no kitchen).
        Gate::define('reports.view', fn (User $user) => $user->role->canViewReports());

        // Admin (users, branches, settings, audit log): writes are owner +
        // admin only. Kitchen staff get 403 on every admin route.
        Gate::define('admin.manage', fn (User $user) => $user->role->canManageAdmin());

        // Admin reads: owner, admin and branch managers — the permission
        // matrix gives manager VIEW on all four admin modules. Reads are
        // branch-scoped for managers (see BranchScope).
        Gate::define('admin.view', fn (User $user) => $user->role->canViewAdmin());
    }
}
