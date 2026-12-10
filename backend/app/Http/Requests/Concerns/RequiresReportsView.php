<?php

namespace App\Http\Requests\Concerns;

use Illuminate\Support\Facades\Gate;

trait RequiresReportsView
{
    public function authorize(): bool
    {
        return Gate::allows('reports.view');
    }
}
