<?php

namespace App\Http\Requests\Menu;

use App\Http\Requests\Concerns\RequiresMenuManage;
use App\Models\Branch;
use Closure;
use Illuminate\Foundation\Http\FormRequest;

class DishCostRequest extends FormRequest
{
    use RequiresMenuManage;

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            // 'all' is allowed through to BranchScope (owner/admin only);
            // any other value must be a real branch.
            'branch_id' => ['nullable', 'string', function (string $attribute, mixed $value, Closure $fail): void {
                if ($value !== 'all' && ! Branch::whereKey($value)->exists()) {
                    $fail('الفرع المختار غير صحيح.');
                }
            }],
        ];
    }
}
