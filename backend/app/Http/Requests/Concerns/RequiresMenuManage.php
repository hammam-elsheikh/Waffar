<?php

namespace App\Http\Requests\Concerns;

use Illuminate\Support\Facades\Gate;

trait RequiresMenuManage
{
    public function authorize(): bool
    {
        return Gate::allows('menu.manage');
    }
}
