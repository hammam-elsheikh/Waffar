<?php

namespace App\Services;

use App\Models\Ingredient;
use App\Models\MenuItem;
use App\Models\PurchaseOrder;
use App\Models\Receipt;
use App\Models\SalesRecord;
use App\Models\Supplier;
use App\Models\User;
use App\Models\VarianceSnapshot;
use App\Models\WasteRecord;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Reports. Every report is branch-scoped (BranchScope resolves the
 * branch first) and returns the same shape for JSON, CSV and PDF:
 * `['title' => ..., 'columns' => [key => label], 'rows' => [...],
 * 'totals' => [...]]`. Kitchen staff never reach these endpoints (the
 * reports.view gate), so money fields are present here.
 *
 * Variance math (spec §11): theoretical stock = stock at the start of
 * the period + receipts − approved waste − theoretical consumption
 * (sales x active-recipe quantities); actual stock is the on-hand stock
 * now. Count adjustments never enter the theoretical side — they are
 * the reconciliation that makes actual differ from theoretical.
 */
class ReportService
{
    public function __construct(
        private readonly StockService $stock,
        private readonly RecipeService $recipes,
        private readonly BranchScope $branches,
        private readonly SettingService $settings,
    ) {}

    /** @return array{from: Carbon, to: Carbon} */
    public function period(?string $from, ?string $to): array
    {
        $toDate = $to !== null ? Carbon::parse($to)->endOfDay() : Carbon::today()->endOfDay();
        $fromDate = $from !== null ? Carbon::parse($from)->startOfDay() : $toDate->copy()->subDays(29)->startOfDay();

        return ['from' => $fromDate, 'to' => $toDate];
    }

    /** @return array<string, mixed> */
    public function inventoryReport(User $user, ?string $branchId): array
    {
        $summary = $this->stock->inventorySummary($user, $branchId);

        $rows = array_map(fn (array $m) => [
            'ingredient_id' => $m['ingredient']->id,
            'ingredient_name' => $m['ingredient']->name,
            'category' => $m['ingredient']->category?->name ?? '',
            'unit' => $m['ingredient']->baseUnit?->name ?? '',
            'stock' => round((float) $m['stock'], 3),
            'par_level' => (float) $m['ingredient']->par_level,
            'below_par' => $m['below_par'] ? 'نعم' : 'لا',
            'expiring_soon' => $m['expiring_soon'] ? 'نعم' : 'لا',
            'value' => $m['value'] ?? null,
        ], $summary['materials']);

        return [
            'title' => 'تقرير المخزون',
            'branch_id' => $summary['branch_id'],
            'branch_name' => $summary['branch_name'],
            'columns' => [
                'ingredient_name' => 'الخامة',
                'category' => 'الفئة',
                'unit' => 'الوحدة',
                'stock' => 'المخزون',
                'par_level' => 'الحد الأدنى',
                'below_par' => 'تحت الحد',
                'expiring_soon' => 'قرب ينتهي',
                'value' => 'القيمة (ج)',
            ],
            'rows' => $rows,
            'totals' => [
                'materials_count' => $summary['materials_count'],
                'batches_count' => $summary['batches_count'],
                'below_par_count' => $summary['below_par_count'],
                'expiring_soon_count' => $summary['expiring_soon_count'],
                'total_value' => $summary['total_value'],
            ],
        ];
    }

    /** @return array<string, mixed> */
    public function wasteReport(?string $branchId, Carbon $from, Carbon $to): array
    {
        $records = WasteRecord::query()
            ->with(['ingredient', 'reason'])
            ->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId))
            ->where('status', 'approved')
            ->whereBetween('created_at', [$from, $to])
            ->get();

        $byReason = $records->groupBy('reason_id')->map(function ($group) {
            $first = $group->first();

            return [
                'section' => 'حسب السبب',
                'name' => $first->reason?->label ?? $first->reason_id,
                'records' => $group->count(),
                'qty' => round((float) $group->sum('qty'), 3),
                'value' => round((float) $group->sum('gross_value'), 2),
            ];
        })->values()->all();

        $byMaterial = $records->groupBy('ingredient_id')->map(function ($group) {
            $first = $group->first();

            return [
                'section' => 'حسب الخامة',
                'name' => $first->ingredient?->name ?? $first->ingredient_id,
                'records' => $group->count(),
                'qty' => round((float) $group->sum('qty'), 3),
                'value' => round((float) $group->sum('gross_value'), 2),
            ];
        })->values()->all();

        return [
            'title' => 'تقرير الهدر',
            'branch_id' => $branchId,
            'from' => $from->toDateString(),
            'to' => $to->toDateString(),
            'columns' => [
                'section' => 'التقسيم',
                'name' => 'الاسم',
                'records' => 'عدد السجلات',
                'qty' => 'الكمية',
                'value' => 'القيمة (ج)',
            ],
            'rows' => [...$byReason, ...$byMaterial],
            'totals' => [
                'records_count' => $records->count(),
                'total_value' => round((float) $records->sum('gross_value'), 2),
            ],
        ];
    }

    /** @return array<string, mixed> */
    public function expiryReport(?string $branchId, int $days): array
    {
        $batches = $this->stock->expiringBatches($branchId, $days);

        $rows = $batches->map(function ($batch) {
            $left = $this->stock->daysLeft($batch->expiry_date);

            return [
                'ingredient_name' => $batch->ingredient?->name ?? $batch->ingredient_id,
                'batch_id' => $batch->id,
                'branch_name' => $batch->branch?->name ?? '',
                'qty_remaining' => round((float) $batch->qty_remaining, 3),
                'unit' => $batch->ingredient?->baseUnit?->name ?? '',
                'expiry_date' => $batch->expiry_date?->toDateString(),
                'days_left' => $left,
                'status' => $this->stock->batchStatus($batch),
            ];
        })->values()->all();

        return [
            'title' => 'تقرير الصلاحية',
            'branch_id' => $branchId,
            'days' => $days,
            'columns' => [
                'ingredient_name' => 'الخامة',
                'batch_id' => 'الدفعة',
                'branch_name' => 'الفرع',
                'qty_remaining' => 'المتبقي',
                'unit' => 'الوحدة',
                'expiry_date' => 'تاريخ الانتهاء',
                'days_left' => 'الأيام المتبقية',
                'status' => 'الحالة',
            ],
            'rows' => $rows,
            'totals' => ['batches_count' => count($rows)],
        ];
    }

    /** @return array<string, mixed> */
    public function varianceReport(?string $branchId, Carbon $from, Carbon $to): array
    {
        $ingredients = Ingredient::query()->orderBy('name')->get();

        $rows = [];

        foreach ($ingredients as $ingredient) {
            $row = $this->varianceRow($ingredient, $branchId, $from, $to);

            if ($row['opening_stock'] == 0 && $row['receipts'] == 0 && $row['waste'] == 0
                && $row['theoretical_consumption'] == 0 && $row['actual_stock'] == 0) {
                continue;
            }

            $rows[] = $row;
        }

        usort($rows, fn ($a, $b) => abs($b['variance']) <=> abs($a['variance']));

        return [
            'title' => 'تقرير الفروقات (الجرد)',
            'branch_id' => $branchId,
            'from' => $from->toDateString(),
            'to' => $to->toDateString(),
            'columns' => [
                'ingredient_name' => 'الخامة',
                'unit' => 'الوحدة',
                'opening_stock' => 'رصيد أول المدة',
                'receipts' => 'الوارد',
                'theoretical_consumption' => 'الاستهلاك النظري',
                'waste' => 'الهدر',
                'theoretical_stock' => 'الرصيد النظري',
                'actual_stock' => 'الرصيد الفعلي',
                'variance' => 'الفرق',
                'variance_pct' => 'الفرق %',
                'exceeds_tolerance' => 'خارج الحد',
            ],
            'rows' => $rows,
            'totals' => [
                'flagged_count' => count(array_filter($rows, fn ($r) => $r['exceeds_tolerance'] === 'نعم')),
            ],
        ];
    }

    /** @return array<string, mixed> */
    private function varianceRow(Ingredient $ingredient, ?string $branchId, Carbon $from, Carbon $to): array
    {
        $movements = DB::table('inventory_movements')
            ->where('ingredient_id', $ingredient->id)
            ->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId));

        $openingBalance = (float) (clone $movements)
            ->where('reference_type', 'opening-balance')
            ->sum('qty');

        // Stock at the start of the period: opening balance plus every
        // movement before the period (count adjustments included — a count
        // approved before the period already reconciled stock to reality).
        $beforePeriod = (float) (clone $movements)
            ->where('reference_type', '!=', 'opening-balance')
            ->where('created_at', '<', $from)
            ->sum('qty');

        $stockAtFrom = round($openingBalance + $beforePeriod, 3);

        $receipts = (float) (clone $movements)
            ->where('type', 'receipt')
            ->where('reference_type', 'receipt')
            ->whereBetween('created_at', [$from, $to])
            ->sum('qty');

        $waste = abs((float) (clone $movements)
            ->where('type', 'waste')
            ->whereBetween('created_at', [$from, $to])
            ->sum('qty'));

        $consumption = $this->theoreticalConsumption($ingredient->id, $branchId, $from, $to);

        $theoretical = round($stockAtFrom + $receipts - $waste - $consumption, 3);
        $actual = round($this->stock->stockForIngredient($ingredient->id, $branchId), 3);
        $variance = VarianceSnapshot::calculate($theoretical, $actual, $this->settings->varianceTolerance());

        return [
            'ingredient_id' => $ingredient->id,
            'ingredient_name' => $ingredient->name,
            'unit' => $ingredient->baseUnit?->name ?? '',
            'opening_stock' => $stockAtFrom,
            'receipts' => round($receipts, 3),
            'theoretical_consumption' => round($consumption, 3),
            'waste' => round($waste, 3),
            'theoretical_stock' => $theoretical,
            'actual_stock' => $actual,
            'variance' => $variance['difference'],
            'variance_pct' => $variance['difference_pct'],
            'exceeds_tolerance' => $variance['exceeds_tolerance'] ? 'نعم' : 'لا',
        ];
    }

    /** Theoretical consumption = sales x recipe quantities in the period. */
    private function theoreticalConsumption(string $ingredientId, ?string $branchId, Carbon $from, Carbon $to): float
    {
        return (float) DB::table('sales_records as s')
            ->join('recipe_items as ri', 'ri.recipe_id', '=', 's.recipe_id')
            ->where('ri.ingredient_id', $ingredientId)
            ->when($branchId !== null, fn ($q) => $q->where('s.branch_id', $branchId))
            // whereDate, not a string/datetime range: sold_on is a date
            // column and SQLite string comparison would miss it either
            // way ('2026-12-10' vs '2026-12-10 00:00:00' bounds).
            ->whereDate('s.sold_on', '>=', $from->toDateString())
            ->whereDate('s.sold_on', '<=', $to->toDateString())
            ->sum(DB::raw('s.qty * ri.qty'));
    }

    /** @return array<string, mixed> */
    public function dishCostReport(User $user, ?string $branchId): array
    {
        $rows = [];

        foreach (MenuItem::query()->orderBy('name')->get() as $item) {
            $cost = $this->recipes->dishCost($item, $branchId);

            $rows[] = [
                'menu_item_id' => $item->id,
                'menu_item_name' => $item->name,
                'category' => $item->category,
                'recipe_version' => $cost['version'],
                'total_cost' => $cost['total_cost'],
                'price' => $cost['price'],
                'margin' => $cost['margin'],
                'margin_pct' => $cost['margin_pct'],
                'has_recipe' => $cost['has_recipe'] ? 'نعم' : 'لا',
            ];
        }

        return [
            'title' => 'تقرير تكلفة الأطباق',
            'branch_id' => $branchId,
            'columns' => [
                'menu_item_name' => 'الطبق',
                'category' => 'الفئة',
                'recipe_version' => 'إصدار الوصفة',
                'total_cost' => 'التكلفة (ج)',
                'price' => 'السعر (ج)',
                'margin' => 'هامش الربح (ج)',
                'margin_pct' => 'هامش الربح %',
                'has_recipe' => 'له وصفة',
            ],
            'rows' => $rows,
            'totals' => [
                'items_count' => count($rows),
                'avg_margin_pct' => count($rows) > 0
                    ? round(array_sum(array_map(fn ($r) => $r['margin_pct'] ?? 0, $rows)) / count($rows), 2)
                    : null,
            ],
        ];
    }

    /** @return array<string, mixed> */
    public function suppliersReport(?string $branchId, Carbon $from, Carbon $to): array
    {
        $rows = [];

        foreach (Supplier::query()->orderBy('name')->get() as $supplier) {
            $orders = PurchaseOrder::query()
                ->where('supplier_id', $supplier->id)
                ->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId))
                ->whereBetween('created_at', [$from, $to])
                ->with('items')
                ->get();

            $receipts = Receipt::query()
                ->where('supplier_id', $supplier->id)
                ->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId))
                ->whereBetween('created_at', [$from, $to])
                ->with('items')
                ->get();

            $orderedValue = round($orders->flatMap->items->sum(fn ($i) => $i->qty * $i->unit_cost), 2);
            $receivedValue = round($receipts->flatMap->items->sum(fn ($i) => $i->qty * $i->unit_cost), 2);

            $rows[] = [
                'supplier_id' => $supplier->id,
                'supplier_name' => $supplier->name,
                'orders_count' => $orders->count(),
                'ordered_value' => $orderedValue,
                'receipts_count' => $receipts->count(),
                'received_value' => $receivedValue,
                'pending_orders' => $orders->filter(
                    fn ($o) => in_array($o->status->value, ['draft', 'sent', 'partially_received'], true),
                )->count(),
            ];
        }

        return [
            'title' => 'تقرير الموردين',
            'branch_id' => $branchId,
            'from' => $from->toDateString(),
            'to' => $to->toDateString(),
            'columns' => [
                'supplier_name' => 'المورد',
                'orders_count' => 'عدد الطلبات',
                'ordered_value' => 'قيمة الطلبات (ج)',
                'receipts_count' => 'عدد الاستلامات',
                'received_value' => 'قيمة المستلم (ج)',
                'pending_orders' => 'طلبات معلّقة',
            ],
            'rows' => $rows,
            'totals' => [
                'ordered_value' => round(array_sum(array_column($rows, 'ordered_value')), 2),
                'received_value' => round(array_sum(array_column($rows, 'received_value')), 2),
            ],
        ];
    }

    /** @return array<string, mixed> */
    public function branchesReport(?string $branchId, Carbon $from, Carbon $to): array
    {
        $branches = $this->branches->branchesInScope($branchId);
        $rows = [];

        foreach ($branches as $branch) {
            $id = $branch->id;

            $sales = SalesRecord::query()
                ->where('branch_id', $id)
                ->whereDate('sold_on', '>=', $from->toDateString())
                ->whereDate('sold_on', '<=', $to->toDateString())
                ->get();

            $waste = WasteRecord::query()
                ->where('branch_id', $id)
                ->where('status', 'approved')
                ->whereBetween('created_at', [$from, $to])
                ->sum('gross_value');

            $rows[] = [
                'branch_id' => $id,
                'branch_name' => $branch->name,
                'inventory_value' => round($this->stock->inventoryValue($id), 2),
                'sales_revenue' => round((float) $sales->sum('total_price'), 2),
                'sales_cost' => round((float) $sales->sum('total_cost'), 2),
                'sales_margin' => round((float) $sales->sum('total_price') - (float) $sales->sum('total_cost'), 2),
                'waste_value' => round((float) $waste, 2),
                'sales_records' => $sales->count(),
            ];
        }

        return [
            'title' => 'تقرير الفروع',
            'from' => $from->toDateString(),
            'to' => $to->toDateString(),
            'columns' => [
                'branch_name' => 'الفرع',
                'inventory_value' => 'قيمة المخزون (ج)',
                'sales_revenue' => 'إيراد المبيعات (ج)',
                'sales_cost' => 'تكلفة المبيعات (ج)',
                'sales_margin' => 'هامش الربح (ج)',
                'waste_value' => 'قيمة الهدر (ج)',
                'sales_records' => 'عدد المبيعات',
            ],
            'rows' => $rows,
            'totals' => [
                'inventory_value' => round(array_sum(array_column($rows, 'inventory_value')), 2),
                'sales_revenue' => round(array_sum(array_column($rows, 'sales_revenue')), 2),
                'waste_value' => round(array_sum(array_column($rows, 'waste_value')), 2),
            ],
        ];
    }

    /** Render a report's rows as CSV text (BOM so Excel opens Arabic). */
    public function toCsv(array $report): string
    {
        $handle = fopen('php://temp', 'r+');
        fwrite($handle, "\xEF\xBB\xBF");
        fputcsv($handle, array_values($report['columns']));

        foreach ($report['rows'] as $row) {
            fputcsv($handle, array_map(
                fn ($key) => $this->csvCell($row[$key] ?? ''),
                array_keys($report['columns']),
            ));
        }

        rewind($handle);
        $csv = stream_get_contents($handle);
        fclose($handle);

        return $csv;
    }

    private function csvCell(mixed $value): string
    {
        if ($value === null) {
            return '';
        }
        if (is_bool($value)) {
            return $value ? 'نعم' : 'لا';
        }

        return (string) $value;
    }
}
