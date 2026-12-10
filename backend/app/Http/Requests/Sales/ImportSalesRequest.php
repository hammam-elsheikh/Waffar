<?php

namespace App\Http\Requests\Sales;

use App\Http\Requests\Concerns\RequiresSalesManage;
use Illuminate\Foundation\Http\FormRequest;

class ImportSalesRequest extends FormRequest
{
    use RequiresSalesManage;

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'branch_id' => ['required', 'string', 'exists:branches,id'],
            'csv' => ['required', 'string', 'max:1000000'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'branch_id.required' => 'اختار الفرع.',
            'branch_id.exists' => 'الفرع المختار غير صحيح.',
            'csv.required' => 'ابعت محتوى ملف الـ CSV.',
        ];
    }
}
