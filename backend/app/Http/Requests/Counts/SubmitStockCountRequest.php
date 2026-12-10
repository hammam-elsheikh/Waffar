<?php

namespace App\Http\Requests\Counts;

use App\Http\Requests\Concerns\RequiresInventoryManage;
use Illuminate\Foundation\Http\FormRequest;

/** Submitting a draft carries no body — this request only enforces the gate. */
class SubmitStockCountRequest extends FormRequest
{
    use RequiresInventoryManage;

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [];
    }
}
