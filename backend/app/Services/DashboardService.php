<?php

namespace App\Services;

use App\Enums\CountStatus;
use App\Enums\PurchaseOrderStatus;
use App\Enums\UserRole;
use App\Enums\WasteStatus;
use App\Models\Branch;
use App\Models\InventoryBatch;
use App\Models\MenuItem;
use App\Models\PurchaseOrder;
use App\Models\StockCount;
use App\Models\User;
use App\Models\WasteRecord;
use Carbon\Carbon;
use Illuminate\Support\Collection;

/**
 * Dashboard aggregates — one call per role dashboard. The frontend
 * dashboard pages used to read hardcoded mock data; this service computes
 * the same sections from the real tables, branch-scoped, with kitchen
 * staff receiving no money fields at all (spec §3.2).
 *
 * "This month" for waste is a rolling 30 days: the seeded waste records
 * are dated relative to now, and the mock totals the dashboards matched
 * (14,090 EGP) cover exactly that window. Pending waste counts in the
 * total — it is real waste waiting for review; rejected waste does not.
 */
class DashboardService
{
    public const WASTE_WINDOW_DAYS = 30;

    public const EXPIRING_DAYS = 14;

    public const KITCHEN_EXPIRING_DAYS = 7;

    public const CRITICAL_DAYS = 3;

    public function __construct(
        private readonly StockService $stock,
    ) {}

    /** @return array<string, mixed> */
    public function forUser(User $user, ?string $branchId): array
    {
        $branchName = $branchId === null
            ? 'كل الفروع'
            : Branch::find($branchId)?->name ?? '';

        $payload = [
            'branch_id' => $branchId,
            'branch_name' => $branchName,
            'role' => $user->role->value,
            'show_money' => $user->canSeeFinancials(),
        ];

        if ($user->role === UserRole::KitchenStaff) {
            return array_merge($payload, $this->kitchenSections($branchId));
        }

        $payload = array_merge($payload, $this->moneySections($user, $branchId));

        if (in_array($user->role, [UserRole::Owner, UserRole::Admin], true)) {
            $payload['branch_comparison'] = $this->branchComparison($user);
            $payload['insights'] = $this->insights($branchId, $payload);
        }

        return $payload;
    }

    /** @return array<string, mixed> */
    private function moneySections(User $user, ?string $branchId): array
    {
        $summary = $this->stock->inventorySummary($user, $branchId);
        $waste = $this->wasteRecords($branchId);
        $expiring = $this->stock->expiringBatches($branchId, self::EXPIRING_DAYS);
        $pending = $waste->where('status', WasteStatus::Pending);
        $counts = $this->countsToApprove($branchId);

        return [
            'inventory_value' => $summary['total_value'],
            'materials_count' => $summary['materials_count'],
            'batches_count' => $summary['batches_count'],
            'waste_cost' => round($waste->sum('gross_value'), 2),
            'waste_records' => $waste->count(),
            'waste_by_reason' => $this->wasteByReason($waste),
            'top_wasted' => $this->topWasted($waste),
            // Dish waste is one event stored as several recipe lines, so
            // counts and lists group by event BEFORE taking five — taking
            // five lines first would let one dish crowd out the list and
            // inflate the pending count.
            'pending_reviews' => $this->groupWasteEvents($pending)->count(),
            'pending_reviews_list' => $this->groupWasteEvents($pending)->take(5)
                ->map(fn (Collection $lines) => $this->mapWasteEvent($lines))->values()->all(),
            'recent_waste' => $this->groupWasteEvents($waste)->take(5)
                ->map(fn (Collection $lines) => $this->mapWasteEvent($lines))->values()->all(),
            'pending_counts' => count($counts),
            'counts_to_approve' => $counts,
            'pending_receipts' => $this->pendingReceipts($branchId),
            'low_stock' => collect($summary['materials'])
                ->filter(fn (array $m) => $m['below_par'])
                ->map(fn (array $m) => [
                    'material' => [
                        'id' => $m['ingredient']->id,
                        'name' => $m['ingredient']->name,
                        'category' => $m['ingredient']->category?->name ?? '',
                        'base_unit' => $m['ingredient']->baseUnit?->name ?? '',
                        'par_level' => (float) $m['ingredient']->par_level,
                    ],
                    'stock' => (float) $m['stock'],
                ])
                ->values()
                ->all(),
            'expiring' => $this->mapBatches($expiring),
        ];
    }

    /** @return array<string, mixed> */
    private function kitchenSections(?string $branchId): array
    {
        $today = WasteRecord::query()
            ->with(['ingredient.baseUnit', 'reason', 'recordedBy', 'menuItem'])
            ->when($branchId !== null, fn ($query) => $query->where('branch_id', $branchId))
            ->where('status', '!=', WasteStatus::Rejected->value)
            ->whereDate('created_at', Carbon::today())
            ->orderByDesc('created_at')
            ->get();

        return [
            'today_waste' => $this->groupWasteEvents($today)
                ->map(fn (Collection $lines) => $this->mapKitchenWasteEvent($lines))->values()->all(),
            'expiring_soon' => $this->mapBatches($this->stock->expiringBatches($branchId, self::KITCHEN_EXPIRING_DAYS)),
            'menu_items' => MenuItem::query()->orderBy('name')->get()
                ->map(fn (MenuItem $m) => ['id' => $m->id, 'name' => $m->name, 'category' => $m->category])
                ->values()
                ->all(),
        ];
    }

    /** Waste of the last 30 days, pending + approved (rejected is not waste). */
    private function wasteRecords(?string $branchId): Collection
    {
        return WasteRecord::query()
            ->with(['ingredient.baseUnit', 'reason', 'recordedBy', 'menuItem'])
            ->when($branchId !== null, fn ($query) => $query->where('branch_id', $branchId))
            ->where('status', '!=', WasteStatus::Rejected->value)
            ->where('created_at', '>=', Carbon::now()->subDays(self::WASTE_WINDOW_DAYS))
            ->orderByDesc('created_at')
            ->get();
    }

    /** @return array<int, array{reason_id: string, label: string, cost: float, pct: int}> */
    private function wasteByReason(Collection $waste): array
    {
        $total = (float) $waste->sum('gross_value');

        return $waste->groupBy('reason_id')
            ->map(function (Collection $group, string $reasonId) use ($total) {
                $cost = round((float) $group->sum('gross_value'), 2);

                return [
                    'reason_id' => $reasonId,
                    'label' => $group->first()->reason?->label ?? $reasonId,
                    'cost' => $cost,
                    'pct' => $total > 0 ? (int) round($cost / $total * 100) : 0,
                ];
            })
            ->sortByDesc('cost')
            ->values()
            ->all();
    }

    /** @return array<int, array{material: array{id: string, name: string, category: string}, cost: float}> */
    private function topWasted(Collection $waste): array
    {
        return $waste->groupBy('ingredient_id')
            ->map(function (Collection $group) {
                $first = $group->first();

                return [
                    'material' => [
                        'id' => $first->ingredient_id,
                        'name' => $first->ingredient?->name ?? $first->ingredient_id,
                        'category' => $first->ingredient?->category?->name ?? '',
                    ],
                    'cost' => round((float) $group->sum('gross_value'), 2),
                ];
            })
            ->sortByDesc('cost')
            ->take(5)
            ->values()
            ->all();
    }

    /** @return array<int, array<string, mixed>> */
    private function countsToApprove(?string $branchId): array
    {
        return StockCount::query()
            ->with(['items.ingredient'])
            ->when($branchId !== null, fn ($query) => $query->where('branch_id', $branchId))
            ->where('status', CountStatus::PendingApproval->value)
            ->orderByDesc('submitted_at')
            ->get()
            ->map(function (StockCount $count) {
                $totalDiff = 0.0;
                foreach ($count->items as $item) {
                    $totalDiff += (float) $item->counted_qty
                        - $this->stock->stockForIngredient($item->ingredient_id, $count->branch_id);
                }

                return [
                    'id' => $count->id,
                    'number' => $count->number,
                    'items_count' => $count->items->count(),
                    'total_diff_kg' => round($totalDiff, 3),
                ];
            })
            ->values()
            ->all();
    }

    /**
     * Orders that can still be received: sent or partially received.
     * Drafts are not expected anywhere — they were never sent to the
     * supplier and cannot be received.
     *
     * @return array<int, array<string, mixed>>
     */
    private function pendingReceipts(?string $branchId): array
    {
        return PurchaseOrder::query()
            ->with(['supplier', 'items'])
            ->when($branchId !== null, fn ($query) => $query->where('branch_id', $branchId))
            ->whereIn('status', [PurchaseOrderStatus::Sent->value, PurchaseOrderStatus::PartiallyReceived->value])
            ->orderBy('expected_date')
            ->get()
            ->map(fn (PurchaseOrder $po) => [
                'id' => $po->id,
                'number' => $po->number,
                'supplier' => ['id' => $po->supplier_id, 'name' => $po->supplier?->name ?? ''],
                'branch_name' => $po->branch?->name ?? '',
                'status' => $po->status->value,
                'items' => $po->items->map(fn ($item) => [
                    'ingredient_id' => $item->ingredient_id,
                    'qty' => (float) $item->qty,
                ])->values()->all(),
            ])
            ->values()
            ->all();
    }

    /** @return array<int, array<string, mixed>> */
    private function branchComparison(User $user): array
    {
        return Branch::query()->orderBy('name')->get()->map(function (Branch $branch) use ($user) {
            $summary = $this->stock->inventorySummary($user, $branch->id);
            $waste = $this->wasteRecords($branch->id);

            return [
                'branch_id' => $branch->id,
                'branch_name' => $branch->name,
                'inventory_value' => $summary['total_value'],
                'waste_cost' => round($waste->sum('gross_value'), 2),
                'waste_records' => $waste->count(),
                'low_stock' => $summary['below_par_count'],
                'expiring' => $this->stock->expiringBatches($branch->id, self::KITCHEN_EXPIRING_DAYS)->count(),
            ];
        })->values()->all();
    }

    /**
     * Computed highlights from the same data — facts, not an AI engine.
     * At most three: the top waste reason, batches about to expire, and
     * (all-branches view only) the branch wasting the most.
     *
     * @return array<int, array{id: string, severity: string, title: string, body: string}>
     */
    private function insights(?string $branchId, array $payload): array
    {
        $insights = [];
        $total = (float) ($payload['waste_cost'] ?? 0);
        $byReason = $payload['waste_by_reason'] ?? [];

        if (! empty($byReason) && $total > 0) {
            $top = $byReason[0];
            $insights[] = [
                'id' => 'insight-top-waste-reason',
                'severity' => $top['pct'] >= 40 ? 'high' : 'medium',
                'title' => "{$top['label']} أعلى سبب للهدر آخر ٣٠ يوم",
                'body' => 'تكلفته '.number_format($top['cost'], 0)." ج ({$top['pct']}% من الهدر).",
            ];
        }

        $critical = collect($payload['expiring'] ?? [])
            ->filter(fn (array $b) => $b['days_left'] !== null && $b['days_left'] <= self::CRITICAL_DAYS);
        if ($critical->isNotEmpty()) {
            $names = $critical->take(3)->map(fn (array $b) => $b['material']['name'])->implode('، ');
            $insights[] = [
                'id' => 'insight-expiring-critical',
                'severity' => 'high',
                'title' => "{$critical->count()} دفعات هتنتهي خلال ٣ أيام",
                'body' => "منها: {$names} — خطط التحضير عليها قبل ما تتلف.",
            ];
        }

        if ($branchId === null) {
            $comparison = collect($payload['branch_comparison'] ?? [])
                ->sortByDesc('waste_cost')
                ->values();
            if ($comparison->count() >= 2 && (float) $comparison[0]['waste_cost'] > 0) {
                $top = $comparison[0];
                $second = $comparison[1];
                $insights[] = [
                    'id' => 'insight-top-waste-branch',
                    'severity' => 'medium',
                    'title' => "{$top['branch_name']} أعلى فروع الهدر آخر ٣٠ يوم",
                    'body' => number_format($top['waste_cost'], 0).' ج مقابل '.number_format($second['waste_cost'], 0)." ج في {$second['branch_name']}.",
                ];
            }
        }

        if (empty($insights)) {
            $insights[] = [
                'id' => 'insight-no-waste',
                'severity' => 'info',
                'title' => 'مفيش هدر مسجّل آخر ٣٠ يوم',
                'body' => 'المخزون ماشي كويس — كمّل كده.',
            ];
        }

        return array_slice($insights, 0, 3);
    }

    /** @return array<string, mixed> */
    /**
     * Collapse waste lines into events: dish waste shares a group_id
     * across its recipe lines, material waste is its own event.
     * Order follows the newest line of each event.
     *
     * @return Collection<int, Collection<int, WasteRecord>>
     */
    private function groupWasteEvents(Collection $records): Collection
    {
        $events = collect();
        $byGroup = [];
        foreach ($records as $record) {
            if ($record->group_id === null) {
                $events->push(collect([$record]));

                continue;
            }
            if (! isset($byGroup[$record->group_id])) {
                $byGroup[$record->group_id] = collect();
                $events->push($byGroup[$record->group_id]);
            }
            $byGroup[$record->group_id]->push($record);
        }

        return $events;
    }

    /** One waste event for money dashboards: a dish group totals its lines. */
    private function mapWasteEvent(Collection $lines): array
    {
        $row = $this->mapWasteRecord($lines->first());
        if ($lines->first()->group_id === null) {
            return $row + ['lines_count' => 1];
        }
        $dishQty = (float) $lines->first()->dish_qty;
        $gross = round((float) $lines->sum('gross_value'), 2);

        return array_merge($row, [
            'ingredient_name' => $lines->first()->menuItem?->name ?? '',
            'base_unit' => 'طبق',
            'qty' => $dishQty,
            'unit_cost' => $dishQty > 0 ? round($gross / $dishQty, 2) : 0.0,
            'gross_value' => $gross,
            'lines_count' => $lines->count(),
        ]);
    }

    /** One waste event for the kitchen dashboard: names and qty, never money. */
    private function mapKitchenWasteEvent(Collection $lines): array
    {
        $r = $lines->first();
        $isDish = $r->group_id !== null;

        return [
            'id' => $r->id,
            'material' => [
                'id' => $isDish ? $r->menu_item_id : $r->ingredient_id,
                'name' => $isDish ? ($r->menuItem?->name ?? '') : ($r->ingredient?->name ?? ''),
                'base_unit' => $isDish ? 'طبق' : ($r->ingredient?->baseUnit?->name ?? ''),
            ],
            'reason_id' => $r->reason_id,
            'reason_label' => $r->reason?->label ?? $r->reason_id,
            'qty' => $isDish ? (float) $r->dish_qty : (float) $r->qty,
            'recorded_by' => $r->recordedBy?->full_name ?? '',
            'menu_item_id' => $r->menu_item_id,
            'menu_item_name' => $r->menuItem?->name,
            'dish_qty' => $r->dish_qty !== null ? (float) $r->dish_qty : null,
            'group_id' => $r->group_id,
            'lines_count' => $lines->count(),
        ];
    }

    private function mapWasteRecord(WasteRecord $record): array
    {
        return [
            'id' => $record->id,
            'branch_id' => $record->branch_id,
            'ingredient_id' => $record->ingredient_id,
            'ingredient_name' => $record->ingredient?->name ?? '',
            'base_unit' => $record->ingredient?->baseUnit?->name ?? '',
            'reason_id' => $record->reason_id,
            'reason_label' => $record->reason?->label ?? $record->reason_id,
            'qty' => (float) $record->qty,
            'unit_cost' => (float) $record->unit_cost,
            'gross_value' => (float) $record->gross_value,
            'status' => $record->status->value,
            'recorded_by' => $record->recordedBy?->full_name ?? '',
            'date' => $record->created_at?->toDateTimeString(),
            'menu_item_id' => $record->menu_item_id,
            'menu_item_name' => $record->menuItem?->name,
            'dish_qty' => $record->dish_qty !== null ? (float) $record->dish_qty : null,
            'group_id' => $record->group_id,
        ];
    }

    /** @return array<int, array<string, mixed>> */
    private function mapBatches(Collection $batches): array
    {
        return $batches->map(function (InventoryBatch $batch) {
            $left = $this->stock->daysLeft($batch->expiry_date ? Carbon::parse($batch->expiry_date) : null);

            return [
                'id' => $batch->id,
                'material' => [
                    'id' => $batch->ingredient_id,
                    'name' => $batch->ingredient?->name ?? '',
                    'base_unit' => $batch->ingredient?->baseUnit?->name ?? '',
                ],
                'qty_remaining' => (float) $batch->qty_remaining,
                'expiry_date' => $batch->expiry_date?->toDateString(),
                'days_left' => $left,
                'status' => $this->stock->batchStatus($batch),
            ];
        })->values()->all();
    }
}
