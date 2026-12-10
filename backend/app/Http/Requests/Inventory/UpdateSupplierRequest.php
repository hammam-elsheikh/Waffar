<?php

namespace App\Http\Requests\Inventory;

use App\Http\Requests\Concerns\RequiresInventoryManage;
use Illuminate\Foundation\Http\FormRequest;

class UpdateSupplierRequest extends FormRequest
{
    use RequiresInventoryManage;

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'string', 'min:2', 'max:255'],
            'phone' => ['nullable', 'string', 'max:30'],
            'email' => ['nullable', 'string', 'email', 'max:255'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'name.min' => 'اسم المورّد قصير أوي.',
            'email.email' => 'اكتب بريد إلكتروني صحيح.',
        ];
    }
}
