<?php

namespace App\Http\Requests\Admin;

use App\Http\Requests\Concerns\RequiresAdminManage;
use App\Services\SettingService;
use Illuminate\Foundation\Http\FormRequest;

class UpdateSettingsRequest extends FormRequest
{
    use RequiresAdminManage;

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $definitions = SettingService::definitions();
        $rules = [];

        foreach ($definitions as $key => $definition) {
            $rules[$key] = match ($definition['type']) {
                'float' => ['sometimes', 'numeric', 'min:0'],
                'int' => ['sometimes', 'integer', 'min:0'],
                default => ['sometimes', 'string'],
            };

            if ($key === 'variance_tolerance') {
                $rules[$key][] = 'max:1';
            }

            if ($key === 'session_lifetime_minutes') {
                $rules[$key][] = 'max:10080';
            }
        }

        return $rules;
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'waste_auto_approve_limit.min' => 'حد الاعتماد التلقائي مينفعش يكون سالب.',
            'variance_tolerance.max' => 'نسبة التسامح لازم تكون بين صفر و 1.',
            'session_lifetime_minutes.max' => 'مدة الجلسة كبيرة أوي (الحد الأقصى أسبوع).',
            'low_stock_threshold.min' => 'حد المخزون المنخفض مينفعش يكون سالب.',
        ];
    }

    /** Unknown keys are rejected — only the defined settings exist. */
    public function withValidator($validator): void
    {
        $validator->after(function ($validator) {
            $unknown = array_diff(array_keys($this->all()), array_keys(SettingService::definitions()));

            foreach ($unknown as $key) {
                $validator->errors()->add($key, 'الإعداد ده مش معروف.');
            }
        });
    }
}
