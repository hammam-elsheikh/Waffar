<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\UnitConversionResource;
use App\Models\UnitConversion;
use Illuminate\Http\JsonResponse;

class UnitConversionController extends Controller
{
    public function index(): JsonResponse
    {
        $conversions = UnitConversion::query()->with(['fromUnit', 'toUnit'])->orderBy('from_unit_id')->get();

        return response()->json(['unit_conversions' => UnitConversionResource::collection($conversions)]);
    }
}
