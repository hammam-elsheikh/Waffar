<?php

namespace App\Http\Requests\Waste;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Anyone authenticated may log waste — kitchen staff record it too, and
 * the unit cost is derived server-side from FEFO batches, so the request
 * never carries a price. The review gate (not this request) guards the
 * approve/reject actions.
 */
class StoreWasteRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'branch_id' => ['required', 'string', 'exists:branches,id'],
            'ingredient_id' => ['required', 'string', 'exists:ingredients,id'],
            'reason_id' => ['required', 'string', 'exists:waste_reasons,id'],
            'qty' => ['required', 'numeric', 'min:0.001'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'branch_id.required' => 'اختار الفرع.',
            'branch_id.exists' => 'الفرع المختار غير صحيح.',
            'ingredient_id.required' => 'اختار الخامة.',
            'ingredient_id.exists' => 'الخامة المختارة غير صحيحة.',
            'reason_id.required' => 'اختار سبب الهدر.',
            'reason_id.exists' => 'سبب الهدر المختار غير صحيح.',
            'qty.required' => 'اكتب الكمية.',
            'qty.min' => 'الكمية لازم تكون أكبر من صفر.',
        ];
    }
}
