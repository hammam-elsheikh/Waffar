<?php

namespace App\Services;

use App\Models\Ingredient;
use App\Models\MenuItem;
use App\Models\Supplier;
use App\Models\User;

/**
 * Global search — the top-bar search box. Reads the real tables: the
 * frontend mock only ever mirrored the seed, so anything created, edited
 * or deleted through the app was invisible to search.
 *
 * Permissions mirror the list endpoints: ingredients and suppliers are
 * listable by every signed-in role; menu items follow `menu.view`
 * (owner / branch manager / kitchen — keeper and admin get none).
 * Kitchen staff never receive money fields (spec §3.2) — this payload
 * carries no prices or costs for them.
 */
class SearchService
{
    public function __construct(
        private readonly StockService $stock,
    ) {}

    /**
     * @return array{materials: list<array<string, mixed>>, suppliers: list<array<string, mixed>>, menuItems: list<array<string, mixed>>}
     */
    public function search(User $user, string $query, ?string $branchId): array
    {
        $pattern = '%'.$this->escapeLike($query).'%';

        return [
            'materials' => $this->searchMaterials($pattern, $branchId),
            'suppliers' => $this->searchSuppliers($pattern),
            'menuItems' => $this->searchMenuItems($user, $pattern),
        ];
    }

    /** @return list<array<string, mixed>> */
    private function searchMaterials(string $pattern, ?string $branchId): array
    {
        return Ingredient::query()
            ->with(['category', 'baseUnit'])
            ->where('name', 'like', $pattern)
            ->orWhereHas('category', fn ($query) => $query->where('name', 'like', $pattern))
            ->orderBy('name')
            ->get()
            ->map(fn (Ingredient $ingredient) => [
                'id' => $ingredient->id,
                'name' => $ingredient->name,
                'category' => $ingredient->category?->name,
                'base_unit' => $ingredient->baseUnit?->name,
                'par_level' => $ingredient->par_level,
                // Live on-hand stock for the resolved branch — the same
                // sum StockService uses everywhere else (0 when the
                // material has no batches yet).
                'stock' => $this->stock->stockForIngredient($ingredient->id, $branchId),
            ])
            ->values()
            ->all();
    }

    /** @return list<array<string, mixed>> */
    private function searchSuppliers(string $pattern): array
    {
        return Supplier::query()
            ->where('name', 'like', $pattern)
            ->orderBy('name')
            ->get()
            ->map(fn (Supplier $supplier) => [
                'id' => $supplier->id,
                'name' => $supplier->name,
                'phone' => $supplier->phone,
            ])
            ->values()
            ->all();
    }

    /** @return list<array<string, mixed>> */
    private function searchMenuItems(User $user, string $pattern): array
    {
        if (! $user->role->canViewMenu()) {
            return [];
        }

        $showMoney = $user->canSeeFinancials();

        return MenuItem::query()
            ->where('name', 'like', $pattern)
            ->orWhere('category', 'like', $pattern)
            ->orderBy('name')
            ->get()
            ->map(function (MenuItem $item) use ($showMoney) {
                $row = [
                    'id' => $item->id,
                    'name' => $item->name,
                    'category' => $item->category,
                ];

                if ($showMoney) {
                    $row['price'] = $item->price;
                }

                return $row;
            })
            ->values()
            ->all();
    }

    /** Escape the LIKE wildcards so a query matches literally. */
    private function escapeLike(string $value): string
    {
        return str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $value);
    }
}
