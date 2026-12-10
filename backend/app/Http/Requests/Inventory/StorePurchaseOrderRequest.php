<?php

namespace App\Http\Requests\Inventory;

use App\Http\Requests\Concerns\RequiresInventoryManage;
use Illuminate\Foundation\Http\FormRequest;

class StorePurchaseOrderRequest extends FormRequest
{
    use RequiresInventoryManage;

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'number' => ['sometimes', 'string', 'max:50', 'unique:purchase_orders,number'],
            'supplier_id' => ['required', 'string', 'exists:suppliers,id'],
            'branch_id' => ['required', 'string', 'exists:branches,id'],
            'expected_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.ingredient_id' => ['required', 'string', 'exists:ingredients,id'],
            'items.*.qty' => ['required', 'numeric', 'min:0.001'],
            'items.*.unit_cost' => ['required', 'numeric', 'min:0'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'number.unique' => 'رقم طلب الشراء ده مستخدم قبل كده.',
            'supplier_id.required' => 'اختار المورّد.',
            'supplier_id.exists' => 'المورّد المختار غير صحيح.',
            'branch_id.required' => 'اختار الفرع.',
            'branch_id.exists' => 'الفرع المختار غير صحيح.',
            'expected_date.date' => 'تاريخ الوصول المتوقع غير صحيح.',
            'items.required' => 'طلب الشراء لازم يكون فيه صنف واحد على الأقل.',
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
