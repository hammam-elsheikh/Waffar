<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Counts\ApproveStockCountRequest;
use App\Http\Requests\Counts\StoreStockCountRequest;
use App\Http\Requests\Counts\SubmitStockCountRequest;
use App\Http\Requests\Counts\UpdateStockCountRequest;
use App\Http\Resources\StockCountResource;
use App\Models\StockCount;
use App\Services\BranchScope;
use App\Services\CountService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class StockCountController extends Controller
{
    public function __construct(
        private readonly CountService $counts,
        private readonly BranchScope $branches,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $branchId = $this->branches->resolveForRead($request->user(), $request->query('branch_id'));

        $counts = StockCount::query()
            ->with(['branch', 'createdBy', 'approvedBy', 'items.ingredient.baseUnit'])
            ->when($branchId !== null, fn ($query) => $query->where('branch_id', $branchId))
            ->when($request->query('status'), fn ($query, $status) => $query->where('status', $status))
            ->orderByDesc('created_at')
            ->get();

        return response()->json(['stock_counts' => StockCountResource::collection($counts)]);
    }

    public function store(StoreStockCountRequest $request): JsonResponse
    {
        $count = $this->counts->createCount($request->validated(), $request->user(), $request);

        return response()->json(
            ['stock_count' => new StockCountResource($count)],
            Response::HTTP_CREATED,
        );
    }

    public function show(StockCount $stockCount, Request $request): JsonResponse
    {
        $this->branches->ensureAccess($request->user(), $stockCount->branch_id);

        return response()->json([
            'stock_count' => new StockCountResource($stockCount->load(['branch', 'createdBy', 'approvedBy', 'items.ingredient.baseUnit'])),
        ]);
    }

    public function update(UpdateStockCountRequest $request, StockCount $stockCount): JsonResponse
    {
        $count = $this->counts->updateCount($stockCount, $request->validated(), $request->user(), $request);

        return response()->json([
            'stock_count' => new StockCountResource($count->load(['branch', 'createdBy', 'approvedBy', 'items.ingredient.baseUnit'])),
        ]);
    }

    public function destroy(StockCount $stockCount, Request $request): Response
    {
        $this->counts->deleteCount($stockCount, $request->user(), $request);

        return response()->noContent();
    }

    public function submit(SubmitStockCountRequest $request, StockCount $stockCount): JsonResponse
    {
        $count = $this->counts->submitCount($stockCount, $request->user(), $request);

        return response()->json([
            'stock_count' => new StockCountResource($count->load(['branch', 'createdBy', 'approvedBy', 'items.ingredient.baseUnit'])),
        ]);
    }

    public function approve(ApproveStockCountRequest $request, StockCount $stockCount): JsonResponse
    {
        $count = $this->counts->approveCount($stockCount, $request->user(), $request);

        return response()->json([
            'stock_count' => new StockCountResource($count->load(['branch', 'createdBy', 'approvedBy', 'items.ingredient.baseUnit'])),
        ]);
    }
}
