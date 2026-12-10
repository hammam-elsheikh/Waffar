<?php

namespace App\Http\Requests\Admin;

use App\Http\Requests\Concerns\RequiresAdminManage;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreBranchRequest extends FormRequest
{
    use RequiresAdminManage;

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            // Stable string id, same shape as the seeded branches.
            'id' => ['required', 'string', 'max:50', 'regex:/^br-[a-z0-9-]+$/', Rule::unique('branches', 'id')],
            'name' => ['required', 'string', 'min:2', 'max:255'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'id.required' => 'اكتب معرّف الفرع (مثال: br-cairo).',
            'id.regex' => 'المعرّف لازم يبدأ بـ br- ويحتوي حروف وأرقام وشرطات بس.',
            'id.unique' => 'المعرّف ده مستخدم قبل كده.',
            'name.required' => 'اكتب اسم الفرع.',
        ];
    }
}
