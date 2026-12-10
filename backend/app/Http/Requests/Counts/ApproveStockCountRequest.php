<?php

namespace App\Http\Requests\Counts;

use App\Http\Requests\Concerns\RequiresCountApprove;
use Illuminate\Foundation\Http\FormRequest;

/** Approving a count carries no body — this request only enforces the gate. */
class ApproveStockCountRequest extends FormRequest
{
    use RequiresCountApprove;

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [];
    }
}
