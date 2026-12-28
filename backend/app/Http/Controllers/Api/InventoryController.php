<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\BatchResource;
use App\Http\Resources\InventoryResource;
use App\Http\Resources\MovementResource;
use App\Models\InventoryBatch;
use App\Models\InventoryMovement;
use App\Services\BranchScope;
use App\Services\ExpiredBatchService;
use App\Services\StockService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class InventoryController extends Controller
{
    public function __construct(
        private readonly StockService $stock,
        private readonly BranchScope $branches,
        private readonly ExpiredBatchService $expiry,
    ) {}

    /** The inventory summary the Inventory page renders. */
    public function index(Request $request): JsonResponse
    {
        $this->expiry->runIfDue();

        $branchId = $this->branches->resolveForRead($request->user(), $request->query('branch_id'));
        $summary = $this->stock->inventorySummary($request->user(), $branchId);

        return response()->json(['inventory' => new InventoryResource($summary)]);
    }

    /** All batches in scope, FEFO order (earliest expiry first). */
    public function batches(Request $request): JsonResponse
    {
        $branchId = $this->branches->resolveForRead($request->user(), $request->query('branch_id'));

        $batches = InventoryBatch::query()
            ->with(['ingredient', 'branch', 'supplier'])
            ->when($branchId !== null, fn ($query) => $query->where('branch_id', $branchId))
            ->where('qty_remaining', '>', 0)
            ->when($request->query('ingredient_id'), fn ($query, $ingredientId) => $query->where('ingredient_id', $ingredientId))
            ->orderBy('expiry_date')
            ->orderBy('received_at')
            ->get();

        return response()->json(['batches' => BatchResource::collection($batches)]);
    }

    /** Batches expiring within the window (default 14 days). */
    public function expiring(Request $request): JsonResponse
    {
        $branchId = $this->branches->resolveForRead($request->user(), $request->query('branch_id'));
        $days = max(1, (int) ($request->query('days', StockService::EXPIRING_SOON_DAYS)));

        $batches = $this->stock->expiringBatches($branchId, $days);

        return response()->json(['batches' => BatchResource::collection($batches)]);
    }

    /** Movement log, newest first; filterable by ingredient / type / branch. */
    public function movements(Request $request): JsonResponse
    {
        $branchId = $this->branches->resolveForRead($request->user(), $request->query('branch_id'));

        $movements = InventoryMovement::query()
            ->with(['ingredient', 'branch', 'performedBy', 'batch'])
            ->when($branchId !== null, fn ($query) => $query->where('branch_id', $branchId))
            ->when($request->query('ingredient_id'), fn ($query, $ingredientId) => $query->where('ingredient_id', $ingredientId))
            ->when($request->query('type'), fn ($query, $type) => $query->where('type', $type))
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->get();

        return response()->json(['movements' => MovementResource::collection($movements)]);
    }
}
