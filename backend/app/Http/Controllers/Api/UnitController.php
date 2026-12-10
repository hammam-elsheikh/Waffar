<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Inventory\StoreUnitRequest;
use App\Http\Requests\Inventory\UpdateUnitRequest;
use App\Http\Resources\UnitResource;
use App\Models\Unit;
use App\Services\InventoryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class UnitController extends Controller
{
    public function __construct(
        private readonly InventoryService $inventory,
    ) {}

    public function index(): JsonResponse
    {
        return response()->json(['units' => UnitResource::collection(Unit::orderBy('name')->get())]);
    }

    public function store(StoreUnitRequest $request): JsonResponse
    {
        $unit = $this->inventory->createUnit($request->validated(), $request);

        return response()->json(['unit' => new UnitResource($unit)], Response::HTTP_CREATED);
    }

    public function show(Unit $unit): JsonResponse
    {
        return response()->json(['unit' => new UnitResource($unit)]);
    }

    public function update(UpdateUnitRequest $request, Unit $unit): JsonResponse
    {
        $unit = $this->inventory->updateUnit($unit, $request->validated(), $request);

        return response()->json(['unit' => new UnitResource($unit)]);
    }

    public function destroy(Unit $unit, Request $request): Response
    {
        $this->inventory->deleteUnit($unit, $request);

        return response()->noContent();
    }
}
