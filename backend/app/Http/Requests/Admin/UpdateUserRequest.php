<?php

namespace App\Http\Requests\Admin;

use App\Enums\UserRole;
use App\Http\Requests\Concerns\HasPasswordRules;
use App\Http\Requests\Concerns\RequiresAdminManage;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Enum;
use Illuminate\Validation\Rules\Password;

class UpdateUserRequest extends FormRequest
{
    use HasPasswordRules, RequiresAdminManage;

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $target = $this->route('user');

        // The role after this update (new one, or the user's current one)
        // decides whether a branch is required.
        $resultRole = $this->filled('role')
            ? (UserRole::tryFrom((string) $this->input('role')) ?? $target->role)
            : $target->role;

        return [
            'full_name' => ['sometimes', 'string', 'min:2', 'max:255'],
            'email' => [
                'sometimes', 'string', 'email', 'max:255',
                Rule::unique('users', 'email')->ignore($target->id),
            ],
            'password' => [
                'sometimes', 'string',
                Password::min(8)->letters()->numbers(),
                'confirmed',
            ],
            'role' => ['sometimes', new Enum(UserRole::class)],
            'branch_id' => [
                // Required only when the role after this update needs a
                // branch and neither the request nor the user has one.
                Rule::requiredIf(fn () => $resultRole->requiresBranch()
                    && ! $this->filled('branch_id')
                    && $target->branch_id === null),
                'nullable', 'string', 'exists:branches,id',
            ],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return array_merge($this->passwordMessages(), [
            'email.email' => 'اكتب بريد إلكتروني صحيح.',
            'email.unique' => 'البريد ده مسجّل قبل كده.',
            'branch_id.required' => 'الدور ده محتاج فرع.',
            'branch_id.exists' => 'الفرع ده مش موجود.',
        ]);
    }
}
