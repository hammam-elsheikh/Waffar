<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\UnitConversion */
class UnitConversionResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'from_unit' => $this->fromUnit?->name,
            'to_unit' => $this->toUnit?->name,
            'factor' => $this->factor,
        ];
    }
}
