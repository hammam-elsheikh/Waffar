<?php

namespace App\Http\Requests\Counts;

use App\Http\Requests\Concerns\RequiresInventoryManage;
use Illuminate\Foundation\Http\FormRequest;

/** Editing a draft replaces its items wholesale — same rules as creating. */
class UpdateStockCountRequest extends FormRequest
{
    use RequiresInventoryManage;

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'items' => ['required', 'array', 'min:1'],
            'items.*.ingredient_id' => ['required', 'string', 'exists:ingredients,id', 'distinct'],
            'items.*.counted_qty' => ['required', 'numeric', 'min:0'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'items.required' => 'الجرد لازم يكون فيه صنف واحد على الأقل.',
            'items.min' => 'الجرد لازم يكون فيه صنف واحد على الأقل.',
            'items.*.ingredient_id.required' => 'اختار الخامة لكل صنف.',
            'items.*.ingredient_id.exists' => 'خامة غير صحيحة في الأصناف.',
            'items.*.ingredient_id.distinct' => 'الخامة مينفعش تتكرر في نفس الجرد.',
            'items.*.counted_qty.required' => 'اكتب الكمية المعدودة لكل صنف.',
            'items.*.counted_qty.min' => 'الكمية المعدودة مينفعش تكون سالبة.',
        ];
    }
}
