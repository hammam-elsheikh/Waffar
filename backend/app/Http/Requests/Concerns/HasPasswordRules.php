<?php

namespace App\Http\Requests\Concerns;

use Illuminate\Validation\Rules\Password;

/**
 * Shared password rule: at least 8 characters, with letters and numbers —
 * the same rule the frontend enforces (utils/validators.js).
 */
trait HasPasswordRules
{
    /** @return list<string|Password> */
    protected function passwordRules(): array
    {
        return ['required', 'string', 'confirmed', Password::min(8)->letters()->numbers()];
    }

    /** @return array<string, string> */
    protected function passwordMessages(): array
    {
        return [
            'password.required' => 'اكتب كلمة المرور.',
            'password.min' => 'كلمة المرور لازم تكون ٨ حروف على الأقل.',
            'password.letters' => 'كلمة المرور لازم فيها حروف وأرقام.',
            'password.numbers' => 'كلمة المرور لازم فيها حروف وأرقام.',
            'password.confirmed' => 'كلمتا المرور مش متطابقتين.',
        ];
    }
}
