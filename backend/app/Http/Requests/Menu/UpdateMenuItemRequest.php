<?php

namespace App\Http\Requests\Menu;

use App\Http\Requests\Concerns\RequiresMenuManage;
use Illuminate\Foundation\Http\FormRequest;

class UpdateMenuItemRequest extends FormRequest
{
    use RequiresMenuManage;

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'string', 'max:255'],
            'category' => ['sometimes', 'string', 'max:255'],
            'price' => ['sometimes', 'numeric', 'min:0'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'price.min' => 'السعر لازم يكون صفر أو أكتر.',
        ];
    }
}
