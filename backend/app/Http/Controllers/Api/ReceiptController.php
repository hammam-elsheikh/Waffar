<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Inventory\StoreReceiptRequest;
use App\Http\Resources\ReceiptResource;
use App\Models\Receipt;
use App\Services\BranchScope;
use App\Services\InventoryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class ReceiptController extends Controller
{
    public function __construct(
        private readonly InventoryService $inventory,
        private readonly BranchScope $branches,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $branchId = $this->branches->resolveForRead($request->user(), $request->query('branch_id'));

        $receipts = Receipt::query()
            ->with(['supplier', 'branch', 'receivedBy', 'items.ingredient', 'items.batch'])
            ->when($branchId !== null, fn ($query) => $query->where('branch_id', $branchId))
            ->orderByDesc('created_at')
            ->get();

        return response()->json(['receipts' => ReceiptResource::collection($receipts)]);
    }

    public function store(StoreReceiptRequest $request): JsonResponse
    {
        $receipt = $this->inventory->createReceipt($request->validated(), $request->user(), $request);

        return response()->json(['receipt' => new ReceiptResource($receipt)], Response::HTTP_CREATED);
    }

    public function show(Receipt $receipt, Request $request): JsonResponse
    {
        $this->branches->ensureAccess($request->user(), $receipt->branch_id);

        return response()->json(
            ['receipt' => new ReceiptResource($receipt->load(['supplier', 'branch', 'receivedBy', 'items.ingredient', 'items.batch']))],
        );
    }
}
