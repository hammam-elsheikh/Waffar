<?php

namespace App\Http\Requests\Notifications;

use Illuminate\Foundation\Http\FormRequest;

class MarkNotificationsReadRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'id' => ['nullable', 'integer', 'exists:notifications,id'],
            'all' => ['nullable', 'boolean'],
        ];
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator): void {
            if ($this->input('id') === null && ! $this->boolean('all')) {
                $validator->errors()->add('id', 'حدّد إشعار واحد أو ابعت all=true لتعليم الكل كمقروء.');
            }
        });
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'id.exists' => 'الإشعار المختار غير صحيح.',
        ];
    }
}
