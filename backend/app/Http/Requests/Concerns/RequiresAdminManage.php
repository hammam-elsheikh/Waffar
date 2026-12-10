<?php

namespace App\Http\Requests\Concerns;

use Illuminate\Support\Facades\Gate;

/** Admin routes are for the owner and the system admin only. */
trait RequiresAdminManage
{
    public function authorize(): bool
    {
        return Gate::allows('admin.manage');
    }
}
