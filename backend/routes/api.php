<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BranchController;
use App\Http\Controllers\Api\CategoryController;
use App\Http\Controllers\Api\IngredientController;
use App\Http\Controllers\Api\InventoryController;
use App\Http\Controllers\Api\InvitationController;
use App\Http\Controllers\Api\PasswordResetController;
use App\Http\Controllers\Api\ProfileController;
use App\Http\Controllers\Api\PurchaseOrderController;
use App\Http\Controllers\Api\ReceiptController;
use App\Http\Controllers\Api\StockCountController;
use App\Http\Controllers\Api\SupplierController;
use App\Http\Controllers\Api\UnitController;
use App\Http\Controllers\Api\UnitConversionController;
use App\Http\Controllers\Api\WasteController;
use App\Http\Controllers\Api\WasteReasonController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Routes — Waffar
|--------------------------------------------------------------------------
|
| Auth uses Sanctum cookie sessions (see apiAuthService.js in the frontend).
| Public endpoints are reachable without a session; everything else needs
| `auth:sanctum`. Responses match the contract in apiAuthService.js exactly.
|
*/

Route::prefix('auth')->group(function (): void {
    Route::post('login', [AuthController::class, 'login'])->middleware('throttle:auth');
    Route::post('register', [AuthController::class, 'register']);
    Route::post('forgot-password', [PasswordResetController::class, 'forgot'])->middleware('throttle:auth');
    Route::get('password-reset/{token}', [PasswordResetController::class, 'verify']);
    Route::post('reset-password', [PasswordResetController::class, 'reset']);
    Route::get('invitations/{token}', [InvitationController::class, 'show']);
    Route::post('invitations/{token}/accept', [InvitationController::class, 'accept']);

    Route::middleware('auth:sanctum')->group(function (): void {
        Route::post('logout', [AuthController::class, 'logout']);
        Route::get('me', [AuthController::class, 'me']);
        Route::put('profile', [ProfileController::class, 'update']);
        Route::put('password', [ProfileController::class, 'changePassword']);
    });
});

Route::get('branches', [BranchController::class, 'index']);

Route::middleware('auth:sanctum')->group(function (): void {
    Route::get('inventory', [InventoryController::class, 'index']);
    Route::get('inventory/batches', [InventoryController::class, 'batches']);
    Route::get('inventory/expiring', [InventoryController::class, 'expiring']);
    Route::get('inventory/movements', [InventoryController::class, 'movements']);

    Route::get('categories', [CategoryController::class, 'index']);
    Route::get('unit-conversions', [UnitConversionController::class, 'index']);

    Route::apiResource('ingredients', IngredientController::class);
    Route::apiResource('units', UnitController::class);
    Route::apiResource('suppliers', SupplierController::class);

    Route::apiResource('purchase-orders', PurchaseOrderController::class);
    Route::post('purchase-orders/{purchaseOrder}/send', [PurchaseOrderController::class, 'send']);

    Route::apiResource('receipts', ReceiptController::class)->only(['index', 'show', 'store']);

    Route::get('waste-reasons', [WasteReasonController::class, 'index']);

    Route::apiResource('waste', WasteController::class)->only(['index', 'show', 'store'])
        ->parameters(['waste' => 'wasteRecord']);
    Route::post('waste/{wasteRecord}/approve', [WasteController::class, 'approve']);
    Route::post('waste/{wasteRecord}/reject', [WasteController::class, 'reject']);

    Route::apiResource('stock-counts', StockCountController::class);
    Route::post('stock-counts/{stockCount}/submit', [StockCountController::class, 'submit']);
    Route::post('stock-counts/{stockCount}/approve', [StockCountController::class, 'approve']);
});
