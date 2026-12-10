<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

/** Global search: a short query plus the branch scope, like every other read. */
class SearchRequest extends FormRequest
{
    public const MIN_QUERY_LENGTH = 2;

    public const MAX_QUERY_LENGTH = 100;

    public function authorize(): bool
    {
        // Any signed-in user may search; each domain is permission-checked
        // in SearchService, mirroring its list endpoint.
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'q' => ['required', 'string', 'min:'.self::MIN_QUERY_LENGTH, 'max:'.self::MAX_QUERY_LENGTH],
            'branch_id' => ['nullable', 'string'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'q.required' => 'اكتب كلمة للبحث.',
            'q.min' => 'البحث لازم يكون حرفين على الأقل.',
            'q.max' => 'البحث أقصاه 100 حرف.',
        ];
    }
}
