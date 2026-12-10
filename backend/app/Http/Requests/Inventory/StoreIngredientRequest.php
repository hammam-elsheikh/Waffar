<?php

namespace App\Http\Requests\Inventory;

use App\Http\Requests\Concerns\RequiresInventoryManage;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreIngredientRequest extends FormRequest
{
    use RequiresInventoryManage;

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'id' => ['sometimes', 'string', 'max:50', Rule::unique('ingredients', 'id')],
            'name' => ['required', 'string', 'min:2', 'max:255'],
            'category_id' => ['required', 'integer', 'exists:categories,id'],
            'base_unit_id' => ['required', 'integer', 'exists:units,id'],
            'par_level' => ['required', 'numeric', 'min:0'],
            'default_unit_cost' => ['required', 'numeric', 'min:0'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'id.unique' => 'المعرّف ده مستخدم قبل كده.',
            'name.required' => 'اكتب اسم الخامة.',
            'name.min' => 'اسم الخامة قصير أوي.',
            'category_id.required' => 'اختار تصنيف الخامة.',
            'category_id.exists' => 'التصنيف المختار غير صحيح.',
            'base_unit_id.required' => 'اختار وحدة القياس الأساسية.',
            'base_unit_id.exists' => 'الوحدة المختارة غير صحيحة.',
            'par_level.required' => 'اكتب الحد الأدنى للمخزون.',
            'par_level.min' => 'الحد الأدنى مينفعش يكون سالب.',
            'default_unit_cost.required' => 'اكتب سعر الوحدة المرجعي.',
            'default_unit_cost.min' => 'السعر مينفعش يكون سالب.',
        ];
    }
}
