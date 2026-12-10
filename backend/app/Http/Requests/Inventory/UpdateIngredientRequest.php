<?php

namespace App\Http\Requests\Inventory;

use App\Http\Requests\Concerns\RequiresInventoryManage;
use Illuminate\Foundation\Http\FormRequest;

class UpdateIngredientRequest extends FormRequest
{
    use RequiresInventoryManage;

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'string', 'min:2', 'max:255'],
            'category_id' => ['sometimes', 'integer', 'exists:categories,id'],
            'base_unit_id' => ['sometimes', 'integer', 'exists:units,id'],
            'par_level' => ['sometimes', 'numeric', 'min:0'],
            'default_unit_cost' => ['sometimes', 'numeric', 'min:0'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'name.min' => 'اسم الخامة قصير أوي.',
            'category_id.exists' => 'التصنيف المختار غير صحيح.',
            'base_unit_id.exists' => 'الوحدة المختارة غير صحيحة.',
            'par_level.min' => 'الحد الأدنى مينفعش يكون سالب.',
            'default_unit_cost.min' => 'السعر مينفعش يكون سالب.',
        ];
    }
}
