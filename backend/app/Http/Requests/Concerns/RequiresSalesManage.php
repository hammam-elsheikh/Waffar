<?php

namespace App\Http\Requests\Concerns;

use Illuminate\Support\Facades\Gate;

trait RequiresSalesManage
{
    public function authorize(): bool
    {
        return Gate::allows('sales.manage');
    }
}
