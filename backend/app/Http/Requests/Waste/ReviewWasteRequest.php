<?php

namespace App\Http\Requests\Waste;

use App\Http\Requests\Concerns\RequiresWasteReview;
use Illuminate\Foundation\Http\FormRequest;

class ReviewWasteRequest extends FormRequest
{
    use RequiresWasteReview;

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'review_notes' => ['nullable', 'string', 'max:1000'],
        ];
    }
}
