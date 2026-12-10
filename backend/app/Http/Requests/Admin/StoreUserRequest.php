<?php

namespace App\Http\Requests\Admin;

use App\Enums\UserRole;
use App\Http\Requests\Concerns\HasPasswordRules;
use App\Http\Requests\Concerns\RequiresAdminManage;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Enum;

class StoreUserRequest extends FormRequest
{
    use HasPasswordRules, RequiresAdminManage;

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'full_name' => ['required', 'string', 'min:2', 'max:255'],
            'email' => [
                'required', 'string', 'email', 'max:255',
                // The users table has a plain unique index on email, so a
                // soft-deleted account keeps its email reserved.
                Rule::unique('users', 'email'),
            ],
            'password' => $this->passwordRules(),
            'role' => ['required', new Enum(UserRole::class)],
            'branch_id' => [
                Rule::requiredIf(fn () => $this->filled('role')
                    && UserRole::tryFrom((string) $this->input('role'))?->requiresBranch()),
                'nullable', 'string', 'exists:branches,id',
            ],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return array_merge($this->passwordMessages(), [
            'full_name.required' => 'اكتب اسم المستخدم.',
            'email.required' => 'اكتب البريد الإلكتروني.',
            'email.email' => 'اكتب بريد إلكتروني صحيح.',
            'email.unique' => 'البريد ده مسجّل قبل كده.',
            'role.required' => 'اختار دور للمستخدم.',
            'branch_id.required' => 'الدور ده محتاج فرع.',
            'branch_id.exists' => 'الفرع ده مش موجود.',
        ]);
    }
}
