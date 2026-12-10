<?php

namespace App\Http\Requests\Reports;

use App\Http\Requests\Concerns\RequiresReportsView;
use Illuminate\Foundation\Http\FormRequest;

class ReportRequest extends FormRequest
{
    use RequiresReportsView;

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'branch_id' => ['nullable', 'string'],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:from'],
            'days' => ['nullable', 'integer', 'min:1', 'max:90'],
            'format' => ['nullable', 'string', 'in:json,csv,pdf'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'from.date_format' => 'التاريخ لازم يكون بالصيغة YYYY-MM-DD.',
            'to.date_format' => 'التاريخ لازم يكون بالصيغة YYYY-MM-DD.',
            'to.after_or_equal' => 'تاريخ النهاية لازم يكون بعد تاريخ البداية.',
            'days.min' => 'عدد الأيام لازم يكون 1 على الأقل.',
            'days.max' => 'عدد الأيام أقصاه 90.',
            'format.in' => 'الصيغة لازم تكون json أو csv أو pdf.',
        ];
    }
}
