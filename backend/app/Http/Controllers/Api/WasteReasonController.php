<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\WasteReasonResource;
use App\Models\WasteReason;
use Illuminate\Http\JsonResponse;

class WasteReasonController extends Controller
{
    public function index(): JsonResponse
    {
        $reasons = WasteReason::query()->orderBy('sort_order')->get();

        return response()->json(['waste_reasons' => WasteReasonResource::collection($reasons)]);
    }
}
