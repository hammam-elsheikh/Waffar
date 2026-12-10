<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Inventory\StorePurchaseOrderRequest;
use App\Http\Requests\Inventory\UpdatePurchaseOrderRequest;
use App\Http\Resources\PurchaseOrderResource;
use App\Models\PurchaseOrder;
use App\Services\BranchScope;
use App\Services\InventoryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class PurchaseOrderController extends Controller
{
    public function __construct(
        private readonly InventoryService $inventory,
        private readonly BranchScope $branches,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $branchId = $this->branches->resolveForRead($request->user(), $request->query('branch_id'));

        $orders = PurchaseOrder::query()
            ->with(['supplier', 'branch', 'items.ingredient'])
            ->when($branchId !== null, fn ($query) => $query->where('branch_id', $branchId))
            ->when($request->query('status'), fn ($query, $status) => $query->where('status', $status))
            ->orderByDesc('created_at')
            ->get();

        return response()->json(['purchase_orders' => PurchaseOrderResource::collection($orders)]);
    }

    public function store(StorePurchaseOrderRequest $request): JsonResponse
    {
        $order = $this->inventory->createPurchaseOrder($request->validated(), $request->user(), $request);

        return response()->json(
            ['purchase_order' => new PurchaseOrderResource($order->load(['supplier', 'branch']))],
            Response::HTTP_CREATED,
        );
    }

    public function show(PurchaseOrder $purchaseOrder, Request $request): JsonResponse
    {
        $this->branches->ensureAccess($request->user(), $purchaseOrder->branch_id);

        return response()->json(
            ['purchase_order' => new PurchaseOrderResource($purchaseOrder->load(['supplier', 'branch', 'items.ingredient']))],
        );
    }

    public function update(UpdatePurchaseOrderRequest $request, PurchaseOrder $purchaseOrder): JsonResponse
    {
        $order = $this->inventory->updatePurchaseOrder($purchaseOrder, $request->validated(), $request->user(), $request);

        return response()->json(
            ['purchase_order' => new PurchaseOrderResource($order->load(['supplier', 'branch']))],
        );
    }

    public function destroy(PurchaseOrder $purchaseOrder, Request $request): Response
    {
        $this->inventory->deletePurchaseOrder($purchaseOrder, $request->user(), $request);

        return response()->noContent();
    }

    public function send(PurchaseOrder $purchaseOrder, Request $request): JsonResponse
    {
        $order = $this->inventory->sendPurchaseOrder($purchaseOrder, $request->user(), $request);

        return response()->json(
            ['purchase_order' => new PurchaseOrderResource($order->load(['supplier', 'branch']))],
        );
    }
}
