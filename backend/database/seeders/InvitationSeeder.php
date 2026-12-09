<?php

namespace Database\Seeders;

use App\Enums\UserRole;
use App\Models\Invitation;
use Illuminate\Database\Seeder;

class InvitationSeeder extends Seeder
{
    /**
     * The same two demo invitations the frontend mock uses, so the demo
     * links keep working: /accept-invite?token=invite-owner-demo and
     * /accept-invite?token=invite-admin-demo. Valid 7 days, one use only.
     * Demo tokens only — real invitations use random tokens.
     */
    public function run(): void
    {
        Invitation::create([
            'email' => 'owner2@waffer.test',
            'full_name' => 'أحمد المالك الجديد',
            'role' => UserRole::Owner,
            'branch_id' => null,
            'token_hash' => Invitation::hashToken('invite-owner-demo'),
            'expires_at' => now()->addDays(7),
        ]);
        Invitation::create([
            'email' => 'admin2@waffer.test',
            'full_name' => 'منى مدير النظام الجديد',
            'role' => UserRole::Admin,
            'branch_id' => null,
            'token_hash' => Invitation::hashToken('invite-admin-demo'),
            'expires_at' => now()->addDays(7),
        ]);
    }
}
