<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Waste\ReviewWasteRequest;
use App\Http\Requests\Waste\StoreWasteRequest;
use App\Http\Resources\WasteResource;
use App\Models\WasteRecord;
use App\Services\BranchScope;
use App\Services\WasteService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class WasteController extends Controller
{
    public function __construct(
        private readonly WasteService $waste,
        private readonly BranchScope $branches,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $branchId = $this->branches->resolveForRead($request->user(), $request->query('branch_id'));
        $showMoney = $request->user()->canSeeFinancials();

        $records = WasteRecord::query()
            ->with(['ingredient', 'reason', 'branch', 'recordedBy', 'reviewedBy'])
            ->when($branchId !== null, fn ($query) => $query->where('branch_id', $branchId))
            ->when($request->query('status'), fn ($query, $status) => $query->where('status', $status))
            ->when($request->query('reason_id'), fn ($query, $reason) => $query->where('reason_id', $reason))
            ->when($request->query('ingredient_id'), fn ($query, $ingredient) => $query->where('ingredient_id', $ingredient))
            ->orderByDesc('created_at')
            ->get();

        return response()->json([
            'waste' => WasteResource::collection($records),
            'records_count' => $records->count(),
            'total_value' => $showMoney ? round($records->sum('gross_value'), 2) : null,
        ]);
    }

    public function store(StoreWasteRequest $request): JsonResponse
    {
        $record = $this->waste->logWaste($request->validated(), $request->user(), $request);

        return response()->json(
            ['waste' => new WasteResource($record)],
            Response::HTTP_CREATED,
        );
    }

    public function show(WasteRecord $wasteRecord, Request $request): JsonResponse
    {
        $this->branches->ensureAccess($request->user(), $wasteRecord->branch_id);

        return response()->json([
            'waste' => new WasteResource($wasteRecord->load(['ingredient', 'reason', 'branch', 'recordedBy', 'reviewedBy'])),
        ]);
    }

    public function approve(ReviewWasteRequest $request, WasteRecord $wasteRecord): JsonResponse
    {
        $record = $this->waste->approveWaste(
            $wasteRecord,
            $request->user(),
            $request->validated('review_notes'),
            $request,
        );

        return response()->json(['waste' => new WasteResource($record)]);
    }

    public function reject(ReviewWasteRequest $request, WasteRecord $wasteRecord): JsonResponse
    {
        $record = $this->waste->rejectWaste(
            $wasteRecord,
            $request->user(),
            $request->validated('review_notes'),
            $request,
        );

        return response()->json(['waste' => new WasteResource($record)]);
    }
}
