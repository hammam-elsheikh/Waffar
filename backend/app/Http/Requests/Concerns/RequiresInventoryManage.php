<?php

namespace App\Http\Requests\Concerns;

use Illuminate\Support\Facades\Gate;

/**
 * Inventory writes are for everyone except kitchen staff (who only read
 * stock). The gate lives in AppServiceProvider; this trait wires it into
 * Form Requests so controllers stay thin.
 */
trait RequiresInventoryManage
{
    public function authorize(): bool
    {
        return Gate::allows('inventory.manage');
    }
}
