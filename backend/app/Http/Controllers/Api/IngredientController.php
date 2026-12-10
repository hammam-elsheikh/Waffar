<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Inventory\StoreIngredientRequest;
use App\Http\Requests\Inventory\UpdateIngredientRequest;
use App\Http\Resources\IngredientResource;
use App\Models\Ingredient;
use App\Services\BranchScope;
use App\Services\InventoryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class IngredientController extends Controller
{
    public function __construct(
        private readonly InventoryService $inventory,
        private readonly BranchScope $branches,
    ) {}

    /** Catalog listing; stock is shown for the resolved branch scope. */
    public function index(Request $request): JsonResponse
    {
        $branchId = $this->branches->resolveForRead($request->user(), $request->query('branch_id'));

        $ingredients = Ingredient::query()
            ->with([
                'category',
                'baseUnit',
                'batches' => fn ($query) => $query
                    ->where('qty_remaining', '>', 0)
                    ->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId)),
            ])
            ->orderBy('name')
            ->get();

        return response()->json(['ingredients' => IngredientResource::collection($ingredients)]);
    }

    public function store(StoreIngredientRequest $request): JsonResponse
    {
        $ingredient = $this->inventory->createIngredient($request->validated(), $request);

        return response()->json(
            ['ingredient' => new IngredientResource($ingredient->load(['category', 'baseUnit', 'batches']))],
            Response::HTTP_CREATED,
        );
    }

    public function show(Ingredient $ingredient, Request $request): JsonResponse
    {
        $branchId = $this->branches->resolveForRead($request->user(), $request->query('branch_id'));
        $ingredient->load([
            'category',
            'baseUnit',
            'batches' => fn ($query) => $query
                ->where('qty_remaining', '>', 0)
                ->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId)),
        ]);

        return response()->json(['ingredient' => new IngredientResource($ingredient)]);
    }

    public function update(UpdateIngredientRequest $request, Ingredient $ingredient): JsonResponse
    {
        $ingredient = $this->inventory->updateIngredient($ingredient, $request->validated(), $request);

        return response()->json(
            ['ingredient' => new IngredientResource($ingredient->load(['category', 'baseUnit', 'batches']))],
        );
    }

    public function destroy(Ingredient $ingredient, Request $request): Response
    {
        $this->inventory->deleteIngredient($ingredient, $request);

        return response()->noContent();
    }
}
