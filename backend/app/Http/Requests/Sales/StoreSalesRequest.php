<?php

namespace App\Http\Requests\Sales;

use App\Http\Requests\Concerns\RequiresSalesManage;
use Illuminate\Foundation\Http\FormRequest;

class StoreSalesRequest extends FormRequest
{
    use RequiresSalesManage;

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'branch_id' => ['required', 'string', 'exists:branches,id'],
            'menu_item_id' => ['required', 'string', 'exists:menu_items,id'],
            'qty' => ['required', 'numeric', 'min:0.001'],
            'sold_on' => ['required', 'date_format:Y-m-d'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'branch_id.required' => 'اختار الفرع.',
            'branch_id.exists' => 'الفرع المختار غير صحيح.',
            'menu_item_id.required' => 'اختار الطبق.',
            'menu_item_id.exists' => 'الطبق المختار غير صحيح.',
            'qty.required' => 'اكتب الكمية.',
            'qty.min' => 'الكمية لازم تكون أكبر من صفر.',
            'sold_on.required' => 'اكتب التاريخ.',
            'sold_on.date_format' => 'التاريخ لازم يكون بالصيغة YYYY-MM-DD.',
        ];
    }
}
