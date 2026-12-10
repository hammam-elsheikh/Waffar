<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\SearchRequest;
use App\Services\BranchScope;
use App\Services\SearchService;
use Illuminate\Http\JsonResponse;

/** Global search over materials, suppliers and menu items — real data. */
class SearchController extends Controller
{
    public function __construct(
        private readonly SearchService $search,
        private readonly BranchScope $branches,
    ) {}

    public function index(SearchRequest $request): JsonResponse
    {
        $branchId = $this->branches->resolveForRead($request->user(), $request->validated('branch_id'));

        return response()->json(
            $this->search->search($request->user(), $request->validated('q'), $branchId),
        );
    }
}
