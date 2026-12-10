<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Menu\DishCostRequest;
use App\Http\Requests\Menu\StoreMenuItemRequest;
use App\Http\Requests\Menu\StoreRecipeRequest;
use App\Http\Requests\Menu\UpdateMenuItemRequest;
use App\Http\Resources\MenuItemResource;
use App\Http\Resources\RecipeResource;
use App\Models\MenuItem;
use App\Services\BranchScope;
use App\Services\RecipeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\Response;

class MenuItemController extends Controller
{
    public function __construct(
        private readonly RecipeService $recipes,
        private readonly BranchScope $branches,
    ) {}

    /** Kitchen staff may list menu names; prices are stripped in the Resource. */
    public function index(Request $request): JsonResponse
    {
        if (! $request->user()->role->canViewMenu()) {
            abort(403, 'معندكش صلاحية تشوف المنيو.');
        }

        $items = MenuItem::query()->with('recipes')->orderBy('name')->get();

        $response = ['menu_items' => MenuItemResource::collection($items)];

        if ($request->user()->canSeeFinancials()) {
            $resolvedBranchId = $this->branches->resolveForRead($request->user(), $request->query('branch_id'));
            // Dish cost needs one concrete branch; mirrors the frontend's
            // costBranchId fallback ("all branches" → Tanta).
            $costBranchId = $resolvedBranchId ?? $request->user()->branch_id ?? 'br-tanta';

            $response['dish_costs'] = $items->mapWithKeys(
                fn (MenuItem $item) => [$item->id => $this->recipes->dishCost($item, $costBranchId)],
            )->all();
        }

        return response()->json($response);
    }

    public function show(MenuItem $menuItem, Request $request): JsonResponse
    {
        if (! $request->user()->role->canViewMenu()) {
            abort(403, 'معندكش صلاحية تشوف المنيو.');
        }

        return response()->json([
            'menu_item' => new MenuItemResource($menuItem->load('recipes')),
        ]);
    }

    public function store(StoreMenuItemRequest $request): JsonResponse
    {
        $item = MenuItem::create($request->validated());

        return response()->json(
            ['menu_item' => new MenuItemResource($item->load('recipes'))],
            Response::HTTP_CREATED,
        );
    }

    public function update(UpdateMenuItemRequest $request, MenuItem $menuItem): JsonResponse
    {
        $menuItem->update($request->validated());

        return response()->json([
            'menu_item' => new MenuItemResource($menuItem->fresh()->load('recipes')),
        ]);
    }

    public function destroy(MenuItem $menuItem): JsonResponse
    {
        Gate::authorize('menu.manage');

        if ($menuItem->sales()->exists()) {
            return response()->json(
                ['message' => 'ماينفعش تحذف الطبق ده — عليه مبيعات مسجّلة.'],
                Response::HTTP_UNPROCESSABLE_ENTITY,
            );
        }

        $menuItem->delete();

        return response()->json(null, Response::HTTP_NO_CONTENT);
    }

    /** Dish cost from the active recipe (FEFO costs); owner/manager only. */
    public function dishCost(DishCostRequest $request, MenuItem $menuItem): JsonResponse
    {
        $branchId = $this->branches->resolveForRead($request->user(), $request->query('branch_id'));

        return response()->json([
            'dish_cost' => $this->recipes->dishCost($menuItem, $branchId),
        ]);
    }

    /** All recipe versions of a dish, newest first. */
    public function recipes(MenuItem $menuItem, Request $request): JsonResponse
    {
        if (! $request->user()->role->canViewMenu()) {
            abort(403, 'معندكش صلاحية تشوف المنيو.');
        }

        return response()->json([
            'recipes' => RecipeResource::collection(
                $menuItem->recipes()->with(['items.ingredient.baseUnit', 'createdBy'])->get(),
            ),
        ]);
    }

    /** Create a new recipe version; the old active one is superseded. */
    public function storeRecipe(StoreRecipeRequest $request, MenuItem $menuItem): JsonResponse
    {
        $recipe = $this->recipes->createVersion(
            $menuItem,
            $request->validated('items'),
            $request->user(),
        );

        return response()->json(
            ['recipe' => new RecipeResource($recipe->load(['items.ingredient.baseUnit', 'createdBy']))],
            Response::HTTP_CREATED,
        );
    }
}
