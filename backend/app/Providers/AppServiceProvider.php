<?php

namespace App\Providers;

use App\Models\User;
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
        // Inventory writes (catalog, purchase orders, receipts) are for
        // everyone except kitchen staff, who only read stock.
        Gate::define('inventory.manage', fn (User $user) => $user->role->canManageInventory());

        // Waste review (approve/reject) and stock-count approval are for
        // the owner and branch managers only.
        Gate::define('waste.review', fn (User $user) => $user->role->canReview());
        Gate::define('count.approve', fn (User $user) => $user->role->canReview());
    }
}
