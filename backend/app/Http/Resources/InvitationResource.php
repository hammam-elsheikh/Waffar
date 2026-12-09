<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\Invitation */
class InvitationResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'email' => $this->email,
            'full_name' => $this->full_name,
            'role' => $this->role->value,
            'branch_id' => $this->branch_id,
            'branch_name' => $this->branch?->name,
        ];
    }
}
