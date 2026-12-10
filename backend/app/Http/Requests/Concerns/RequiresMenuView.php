<?php

namespace App\Http\Requests\Concerns;

use Illuminate\Support\Facades\Gate;

trait RequiresMenuView
{
    public function authorize(): bool
    {
        return Gate::allows('menu.view');
    }
}
