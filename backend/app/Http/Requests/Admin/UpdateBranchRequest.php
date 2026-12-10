<?php

namespace App\Http\Requests\Admin;

use App\Http\Requests\Concerns\RequiresAdminManage;
use Illuminate\Foundation\Http\FormRequest;

class UpdateBranchRequest extends FormRequest
{
    use RequiresAdminManage;

    /** The branch id is immutable — it is referenced by users and stock. */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'min:2', 'max:255'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'name.required' => 'اكتب اسم الفرع.',
        ];
    }
}
