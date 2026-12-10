<?php

namespace App\Http\Requests\Inventory;

use App\Http\Requests\Concerns\RequiresInventoryManage;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreSupplierRequest extends FormRequest
{
    use RequiresInventoryManage;

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'id' => ['sometimes', 'string', 'max:50', Rule::unique('suppliers', 'id')],
            'name' => ['required', 'string', 'min:2', 'max:255'],
            'phone' => ['nullable', 'string', 'max:30'],
            'email' => ['nullable', 'string', 'email', 'max:255'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'id.unique' => 'المعرّف ده مستخدم قبل كده.',
            'name.required' => 'اكتب اسم المورّد.',
            'name.min' => 'اسم المورّد قصير أوي.',
            'email.email' => 'اكتب بريد إلكتروني صحيح.',
        ];
    }
}
