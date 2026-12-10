<?php

namespace App\Http\Requests\Concerns;

use Illuminate\Support\Facades\Gate;

/**
 * Stock-count approval is for the owner and branch managers only. The
 * gate lives in AppServiceProvider; this trait wires it into Form
 * Requests so controllers stay thin.
 */
trait RequiresCountApprove
{
    public function authorize(): bool
    {
        return Gate::allows('count.approve');
    }
}
