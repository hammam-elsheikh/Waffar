<?php

namespace App\Http\Requests\Menu;

use App\Http\Requests\Concerns\RequiresMenuManage;
use Illuminate\Foundation\Http\FormRequest;

class StoreMenuItemRequest extends FormRequest
{
    use RequiresMenuManage;

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'id' => ['nullable', 'string', 'max:64', 'unique:menu_items,id'],
            'name' => ['required', 'string', 'max:255'],
            'category' => ['required', 'string', 'max:255'],
            'price' => ['required', 'numeric', 'min:0'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'id.unique' => 'المعرّف ده مستخدم قبل كده.',
            'name.required' => 'اكتب اسم الطبق.',
            'category.required' => 'اكتب الفئة.',
            'price.required' => 'اكتب السعر.',
            'price.min' => 'السعر لازم يكون صفر أو أكتر.',
        ];
    }
}
