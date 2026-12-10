<?php

namespace App\Http\Resources;

use App\Models\InventoryBatch;
use App\Services\StockService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Wraps the array StockService::inventorySummary() returns and shapes it
 * for the Inventory page (same fields as the frontend mock's getInventory,
 * in snake_case). Kitchen staff never receive unit_cost, value or
 * total_value (spec §3.2) — enforced here, server-side.
 */
class InventoryResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $showMoney = $request->user()?->canSeeFinancials() ?? false;
        $stock = app(StockService::class);
        $summary = $this->resource;

        $materials = array_map(function (array $entry) use ($showMoney, $stock) {
            $ingredient = $entry['ingredient'];

            $batches = $entry['batches']->map(function (InventoryBatch $batch) use ($showMoney, $stock) {
                $data = [
                    'id' => $batch->id,
                    'branch_id' => $batch->branch_id,
                    'branch_name' => $batch->branch?->name,
                    'qty_remaining' => $batch->qty_remaining,
                    'expiry_date' => $batch->expiry_date?->toDateString(),
                    'days_left' => $stock->daysLeft($batch->expiry_date),
                    'status' => $stock->batchStatus($batch),
                ];
                if ($showMoney) {
                    $data['unit_cost'] = $batch->unit_cost;
                }

                return $data;
            })->values()->all();

            $material = [
                'id' => $ingredient->id,
                'name' => $ingredient->name,
                'category' => $ingredient->category?->name,
                'base_unit' => $ingredient->baseUnit?->name,
                'par_level' => $ingredient->par_level,
                'stock' => $entry['stock'],
                'below_par' => $entry['below_par'],
                'expiring_soon' => $entry['expiring_soon'],
                'batches' => $batches,
            ];

            if ($showMoney) {
                $material['unit_cost'] = $ingredient->default_unit_cost;
                $material['value'] = $entry['value'];
            }

            return $material;
        }, $summary['materials']);

        return [
            'branch_id' => $summary['branch_id'],
            'branch_name' => $summary['branch_name'],
            'show_money' => $showMoney,
            'show_branch_names' => $summary['show_branch_names'],
            'materials' => $materials,
            'materials_count' => $summary['materials_count'],
            'batches_count' => $summary['batches_count'],
            'below_par_count' => $summary['below_par_count'],
            'expiring_soon_count' => $summary['expiring_soon_count'],
            'total_value' => $showMoney ? $summary['total_value'] : null,
        ];
    }
}
