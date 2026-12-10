<?php

namespace App\Http\Requests\Menu;

use App\Http\Requests\Concerns\RequiresMenuManage;
use Illuminate\Foundation\Http\FormRequest;

class StoreRecipeRequest extends FormRequest
{
    use RequiresMenuManage;

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'items' => ['required', 'array', 'min:1'],
            'items.*.ingredient_id' => ['required', 'string', 'distinct', 'exists:ingredients,id'],
            'items.*.qty' => ['required', 'numeric', 'min:0.001'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'items.required' => 'الوصفة لازم يكون فيها خامة واحدة على الأقل.',
            'items.*.ingredient_id.required' => 'اختار الخامة.',
            'items.*.ingredient_id.distinct' => 'الخامة متكررة في الوصفة.',
            'items.*.ingredient_id.exists' => 'في خامة مش موجودة.',
            'items.*.qty.required' => 'اكتب الكمية.',
            'items.*.qty.min' => 'الكمية لازم تكون أكبر من صفر.',
        ];
    }
}
