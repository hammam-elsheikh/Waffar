<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Sales\ImportSalesRequest;
use App\Http\Requests\Sales\StoreSalesRequest;
use App\Http\Resources\SalesRecordResource;
use App\Models\SalesRecord;
use App\Services\BranchScope;
use App\Services\SalesService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\Response;

class SalesController extends Controller
{
    public function __construct(
        private readonly SalesService $sales,
        private readonly BranchScope $branches,
    ) {}

    public function index(Request $request): JsonResponse
    {
        Gate::authorize('sales.view');

        $branchId = $this->branches->resolveForRead($request->user(), $request->query('branch_id'));
        $showMoney = $request->user()->canSeeFinancials();

        $records = SalesRecord::query()
            ->with(['menuItem', 'recipe', 'branch', 'recordedBy'])
            ->when($branchId !== null, fn ($query) => $query->where('branch_id', $branchId))
            ->when($request->query('menu_item_id'), fn ($query, $item) => $query->where('menu_item_id', $item))
            ->when($request->query('from'), fn ($query, $from) => $query->whereDate('sold_on', '>=', $from))
            ->when($request->query('to'), fn ($query, $to) => $query->whereDate('sold_on', '<=', $to))
            ->orderByDesc('sold_on')
            ->orderByDesc('id')
            ->get();

        return response()->json([
            'sales' => SalesRecordResource::collection($records),
            'records_count' => $records->count(),
            'total_revenue' => $showMoney ? round((float) $records->sum('total_price'), 2) : null,
            'total_cost' => $showMoney ? round((float) $records->sum('total_cost'), 2) : null,
        ]);
    }

    public function show(SalesRecord $sale, Request $request): JsonResponse
    {
        Gate::authorize('sales.view');
        $this->branches->ensureAccess($request->user(), $sale->branch_id);

        return response()->json([
            'sale' => new SalesRecordResource($sale->load(['menuItem', 'recipe', 'branch', 'recordedBy'])),
        ]);
    }

    public function store(StoreSalesRequest $request): JsonResponse
    {
        $this->branches->ensureAccess($request->user(), $request->validated('branch_id'));

        $record = $this->sales->recordSale($request->validated(), $request->user());

        return response()->json(
            ['sale' => new SalesRecordResource($record->load(['menuItem', 'recipe', 'branch', 'recordedBy']))],
            Response::HTTP_CREATED,
        );
    }

    /** Preview a CSV import: valid / invalid / duplicate rows, no writes. */
    public function importPreview(ImportSalesRequest $request): JsonResponse
    {
        // Imports always target one concrete branch (never "all").
        $branchId = $request->validated('branch_id');
        $this->branches->ensureAccess($request->user(), $branchId);
        $preview = $this->sales->previewImport($request->validated('csv'), $branchId);

        return response()->json([
            'valid_count' => count($preview['valid']),
            'invalid_count' => count($preview['invalid']),
            'duplicates_count' => count($preview['duplicates']),
            'valid' => $preview['valid'],
            'invalid' => $preview['invalid'],
            'duplicates' => $preview['duplicates'],
        ]);
    }

    /** Commit a CSV import: store valid rows, skip duplicates/invalid. */
    public function import(ImportSalesRequest $request): JsonResponse
    {
        $branchId = $request->validated('branch_id');
        $this->branches->ensureAccess($request->user(), $branchId);
        $result = $this->sales->commitImport($request->validated('csv'), $branchId, $request->user());

        return response()->json(['import' => $result], Response::HTTP_CREATED);
    }
}
