<?php

namespace App\Http\Requests\Inventory;

use App\Http\Requests\Concerns\RequiresInventoryManage;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateUnitRequest extends FormRequest
{
    use RequiresInventoryManage;

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'string', 'min:1', 'max:50', Rule::unique('units', 'name')->ignore($this->route('unit'))],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'name.unique' => 'الوحدة دي موجودة قبل كده.',
        ];
    }
}
