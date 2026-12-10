<?php

namespace App\Http\Requests\Inventory;

use App\Http\Requests\Concerns\RequiresInventoryManage;
use Illuminate\Foundation\Http\FormRequest;

class UpdatePurchaseOrderRequest extends FormRequest
{
    use RequiresInventoryManage;

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'supplier_id' => ['sometimes', 'string', 'exists:suppliers,id'],
            'expected_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'items' => ['sometimes', 'array', 'min:1'],
            'items.*.ingredient_id' => ['required', 'string', 'exists:ingredients,id'],
            'items.*.qty' => ['required', 'numeric', 'min:0.001'],
            'items.*.unit_cost' => ['required', 'numeric', 'min:0'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'supplier_id.exists' => 'المورّد المختار غير صحيح.',
            'expected_date.date' => 'تاريخ الوصول المتوقع غير صحيح.',
            'items.min' => 'طلب الشراء لازم يكون فيه صنف واحد على الأقل.',
            'items.*.ingredient_id.required' => 'اختار الخامة لكل صنف.',
            'items.*.ingredient_id.exists' => 'خامة غير صحيحة في الأصناف.',
            'items.*.qty.required' => 'اكتب الكمية لكل صنف.',
            'items.*.qty.min' => 'الكمية لازم تكون أكبر من صفر.',
            'items.*.unit_cost.required' => 'اكتب سعر الوحدة لكل صنف.',
            'items.*.unit_cost.min' => 'السعر مينفعش يكون سالب.',
        ];
    }
}
