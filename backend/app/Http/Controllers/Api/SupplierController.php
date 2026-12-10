<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Inventory\StoreSupplierRequest;
use App\Http\Requests\Inventory\UpdateSupplierRequest;
use App\Http\Resources\SupplierResource;
use App\Models\Supplier;
use App\Services\InventoryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class SupplierController extends Controller
{
    public function __construct(
        private readonly InventoryService $inventory,
    ) {}

    public function index(): JsonResponse
    {
        return response()->json(['suppliers' => SupplierResource::collection(Supplier::orderBy('name')->get())]);
    }

    public function store(StoreSupplierRequest $request): JsonResponse
    {
        $supplier = $this->inventory->createSupplier($request->validated(), $request);

        return response()->json(['supplier' => new SupplierResource($supplier)], Response::HTTP_CREATED);
    }

    public function show(Supplier $supplier): JsonResponse
    {
        return response()->json(['supplier' => new SupplierResource($supplier)]);
    }

    public function update(UpdateSupplierRequest $request, Supplier $supplier): JsonResponse
    {
        $supplier = $this->inventory->updateSupplier($supplier, $request->validated(), $request);

        return response()->json(['supplier' => new SupplierResource($supplier)]);
    }

    public function destroy(Supplier $supplier, Request $request): Response
    {
        $this->inventory->deleteSupplier($supplier, $request);

        return response()->noContent();
    }
}
