<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\BranchResource;
use App\Models\Branch;
use Illuminate\Http\JsonResponse;

class BranchController extends Controller
{
    /** Public: the register page needs the branch list before login. */
    public function index(): JsonResponse
    {
        return response()->json([
            'branches' => BranchResource::collection(Branch::orderBy('name')->get()),
        ]);
    }
}
