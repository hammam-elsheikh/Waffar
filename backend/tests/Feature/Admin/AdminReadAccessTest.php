<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Manager read access (matrix VIEW rows): managers can read users, branches,
 * settings and the audit log, branch-scoped to their own branch. Writes stay
 * owner + admin only; keeper/kitchen get 403 on every admin route.
 */
class AdminReadAccessTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    private function owner(): User
    {
        return User::where('email', 'owner@waffer.test')->firstOrFail();
    }

    private function admin(): User
    {
        return User::where('email', 'admin@waffer.test')->firstOrFail();
    }

    private function manager(): User
    {
        return User::where('email', 'manager@waffer.test')->firstOrFail();
    }

    private function keeper(): User
    {
        return User::where('email', 'keeper@waffer.test')->firstOrFail();
    }

    private function kitchen(): User
    {
        return User::where('email', 'kitchen@waffer.test')->firstOrFail();
    }

    public function test_manager_reads_users_branch_scoped_and_other_branches_are_403(): void
    {
        // Own branch only, no filter needed.
        $this->actingAs($this->manager())->getJson('/api/admin/users')
            ->assertOk()->assertJsonPath('users_count', 3);

        // Explicit own branch works; the other branch and 'all' are 403.
        $this->actingAs($this->manager())->getJson('/api/admin/users?branch_id=br-tanta')
            ->assertOk()->assertJsonPath('users_count', 3);
        $this->actingAs($this->manager())->getJson('/api/admin/users?branch_id=br-mahalla')
            ->assertForbidden();
        $this->actingAs($this->manager())->getJson('/api/admin/users?branch_id=all')
            ->assertForbidden();
    }

    public function test_manager_reads_single_users_only_inside_their_branch(): void
    {
        $this->actingAs($this->manager())->getJson('/api/admin/users/'.$this->keeper()->id)
            ->assertOk()->assertJsonPath('user.email', 'keeper@waffer.test');

        // The owner has no branch, so a manager may not open them either.
        $this->actingAs($this->manager())->getJson('/api/admin/users/'.$this->owner()->id)
            ->assertForbidden();
        $this->actingAs($this->manager())->getJson('/api/admin/users/'.$this->admin()->id)
            ->assertForbidden();
    }

    public function test_manager_reads_branches_and_settings_but_cannot_write_them(): void
    {
        $this->actingAs($this->manager())->getJson('/api/admin/branches')
            ->assertOk()->assertJsonCount(1, 'branches')
            ->assertJsonPath('branches.0.id', 'br-tanta');
        $this->actingAs($this->manager())->getJson('/api/admin/branches/br-tanta')->assertOk();
        $this->actingAs($this->manager())->getJson('/api/admin/branches/br-mahalla')->assertForbidden();

        $this->actingAs($this->manager())->getJson('/api/admin/settings')->assertOk();

        $this->actingAs($this->manager())->putJson('/api/admin/settings', [
            'waste_auto_approve_limit' => 100,
        ])->assertForbidden();
        $this->actingAs($this->manager())->postJson('/api/admin/branches', [
            'id' => 'br-cairo',
            'name' => 'فرع القاهرة',
        ])->assertForbidden();
    }

    public function test_manager_cannot_write_users(): void
    {
        $this->actingAs($this->manager())->postJson('/api/admin/users', [
            'full_name' => 'أمين جديد',
            'email' => 'keeper2@waffer.test',
            'password' => 'Keeper123',
            'password_confirmation' => 'Keeper123',
            'role' => 'store_keeper',
            'branch_id' => 'br-tanta',
        ])->assertForbidden();

        $this->actingAs($this->manager())->putJson('/api/admin/users/'.$this->keeper()->id, [
            'full_name' => 'أمين المخزن',
        ])->assertForbidden();

        $this->actingAs($this->manager())->deleteJson('/api/admin/users/'.$this->keeper()->id)
            ->assertForbidden();
    }

    public function test_manager_reads_only_their_branchs_audit_rows(): void
    {
        // One Tanta row (keeper logs waste) and one Mahalla row (a Mahalla
        // keeper logs waste) — the manager must see only the Tanta one.
        $this->actingAs($this->keeper())->postJson('/api/waste', [
            'branch_id' => 'br-tanta',
            'ingredient_id' => 'm-chicken',
            'qty' => 1,
            'reason_id' => 'damaged',
        ])->assertCreated();

        $mahallaKeeper = $this->actingAs($this->owner())->postJson('/api/admin/users', [
            'full_name' => 'أمين المحلة',
            'email' => 'keeper-mahalla@waffer.test',
            'password' => 'Keeper123',
            'password_confirmation' => 'Keeper123',
            'role' => 'store_keeper',
            'branch_id' => 'br-mahalla',
        ])->assertCreated()->json('user.id');

        $this->actingAs(User::findOrFail($mahallaKeeper))->postJson('/api/waste', [
            'branch_id' => 'br-mahalla',
            'ingredient_id' => 'm-chicken',
            'qty' => 1,
            'reason_id' => 'damaged',
        ])->assertCreated();

        $response = $this->actingAs($this->manager())->getJson('/api/admin/audit-log')->assertOk();
        $this->assertGreaterThanOrEqual(1, $response->json('audit_logs_count'));
        $this->assertTrue(collect(array_column($response->json('audit_logs'), 'user_branch_id'))
            ->every(fn ($branchId) => $branchId === 'br-tanta'));

        $this->actingAs($this->manager())->getJson('/api/admin/audit-log?branch_id=br-mahalla')
            ->assertForbidden();
        $this->actingAs($this->manager())->getJson('/api/admin/audit-log?branch_id=all')
            ->assertForbidden();
    }

    public function test_kitchen_gets_403_on_every_admin_read(): void
    {
        $this->actingAs($this->kitchen())->getJson('/api/admin/users')->assertForbidden();
        $this->actingAs($this->kitchen())->getJson('/api/admin/branches')->assertForbidden();
        $this->actingAs($this->kitchen())->getJson('/api/admin/settings')->assertForbidden();
        $this->actingAs($this->kitchen())->getJson('/api/admin/audit-log')->assertForbidden();
    }
}
