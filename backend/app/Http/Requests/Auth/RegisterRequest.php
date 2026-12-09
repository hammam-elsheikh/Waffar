<?php

namespace App\Http\Requests\Auth;

use App\Enums\UserRole;
use App\Http\Requests\Concerns\HasPasswordRules;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class RegisterRequest extends FormRequest
{
    use HasPasswordRules;

    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge(['email' => strtolower(trim((string) $this->input('email')))]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $role = UserRole::tryFrom((string) $this->input('role'));

        return [
            'full_name' => ['required', 'string', 'min:3', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users,email'],
            'password' => $this->passwordRules(),
            'role' => ['required', 'string', Rule::in(UserRole::publicRegistrationValues())],
            // Branch is mandatory for branch-scoped roles, forbidden for owner/admin.
            'branch_id' => $role !== null && $role->requiresBranch()
                ? ['required', 'string', 'exists:branches,id']
                : ['nullable', 'string', 'exists:branches,id'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return array_merge($this->passwordMessages(), [
            'full_name.required' => 'اكتب اسمك بالكامل.',
            'full_name.min' => 'اكتب اسمك بالكامل (٣ حروف على الأقل).',
            'email.required' => 'اكتب بريدك الإلكتروني.',
            'email.email' => 'اكتب بريد إلكتروني صحيح.',
            'email.unique' => 'البريد ده مسجّل قبل كده. جرّب تسجّل دخول.',
            'role.required' => 'اختار دورك في الفرع.',
            'role.in' => 'دور غير متاح للتسجيل من الصفحة العامة. حسابه بيتعمل بدعوة من إدارة النظام.',
            'branch_id.required' => 'اختار الفرع اللي بتشتغل فيه.',
            'branch_id.exists' => 'الفرع المختار غير صحيح.',
        ]);
    }
}
