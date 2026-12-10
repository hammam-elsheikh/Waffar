<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AdminUserTest extends TestCase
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

    public function test_owner_and_admin_list_all_users_managers_see_only_their_branch(): void
    {
        $this->actingAs($this->owner())->getJson('/api/admin/users')
            ->assertOk()->assertJsonPath('users_count', 5);
        $this->actingAs($this->admin())->getJson('/api/admin/users')
            ->assertOk()->assertJsonPath('users_count', 5);

        // The Tanta manager sees only Tanta's staff (manager, keeper, kitchen).
        $this->actingAs($this->manager())->getJson('/api/admin/users')
            ->assertOk()->assertJsonPath('users_count', 3);

        $this->actingAs($this->keeper())->getJson('/api/admin/users')->assertForbidden();
    }

    public function test_owner_can_create_an_owner_and_an_admin_can_create_a_keeper(): void
    {
        $this->actingAs($this->owner())->postJson('/api/admin/users', [
            'full_name' => 'مالك تاني',
            'email' => 'owner3@waffer.test',
            'password' => 'Owner1234',
            'password_confirmation' => 'Owner1234',
            'role' => 'owner',
        ])->assertCreated()->assertJsonPath('user.role', 'owner');

        $this->assertDatabaseHas('users', ['email' => 'owner3@waffer.test', 'role' => 'owner', 'branch_id' => null]);

        $this->actingAs($this->admin())->postJson('/api/admin/users', [
            'full_name' => 'أمين جديد',
            'email' => 'keeper2@waffer.test',
            'password' => 'Keeper123',
            'password_confirmation' => 'Keeper123',
            'role' => 'store_keeper',
            'branch_id' => 'br-tanta',
        ])->assertCreated()->assertJsonPath('user.branch_id', 'br-tanta');
    }

    public function test_admin_cannot_create_an_owner(): void
    {
        $this->actingAs($this->admin())->postJson('/api/admin/users', [
            'full_name' => 'مالك مزيف',
            'email' => 'fake-owner@waffer.test',
            'password' => 'Owner1234',
            'password_confirmation' => 'Owner1234',
            'role' => 'owner',
        ])->assertUnprocessable();

        $this->assertDatabaseMissing('users', ['email' => 'fake-owner@waffer.test']);
    }

    public function test_branch_role_requires_a_branch_and_owner_role_drops_it(): void
    {
        $this->actingAs($this->owner())->postJson('/api/admin/users', [
            'full_name' => 'مدير بلا فرع',
            'email' => 'nobranch@waffer.test',
            'password' => 'Manager12',
            'password_confirmation' => 'Manager12',
            'role' => 'branch_manager',
        ])->assertUnprocessable();

        $this->actingAs($this->owner())->postJson('/api/admin/users', [
            'full_name' => 'مالك بفرع',
            'email' => 'owner-branch@waffer.test',
            'password' => 'Owner1234',
            'password_confirmation' => 'Owner1234',
            'role' => 'owner',
            'branch_id' => 'br-tanta',
        ])->assertCreated()->assertJsonPath('user.branch_id', null);
    }

    public function test_password_is_hashed_and_weak_passwords_rejected(): void
    {
        $this->actingAs($this->owner())->postJson('/api/admin/users', [
            'full_name' => 'ضعيف',
            'email' => 'weak@waffer.test',
            'password' => '123',
            'password_confirmation' => '123',
            'role' => 'store_keeper',
            'branch_id' => 'br-tanta',
        ])->assertUnprocessable();

        $response = $this->actingAs($this->owner())->postJson('/api/admin/users', [
            'full_name' => 'قوي',
            'email' => 'strong@waffer.test',
            'password' => 'Strong123',
            'password_confirmation' => 'Strong123',
            'role' => 'store_keeper',
            'branch_id' => 'br-tanta',
        ])->assertCreated();

        $user = User::findOrFail($response->json('user.id'));
        $this->assertTrue(Hash::check('Strong123', $user->password));
        $this->assertNotSame('Strong123', $user->password);
    }

    public function test_role_change_and_password_change_work(): void
    {
        $keeper = $this->keeper();

        $this->actingAs($this->owner())->putJson("/api/admin/users/{$keeper->id}", [
            'role' => 'branch_manager',
            'password' => 'NewPass123',
            'password_confirmation' => 'NewPass123',
        ])->assertOk()->assertJsonPath('user.role', 'branch_manager');

        $this->assertTrue(Hash::check('NewPass123', $keeper->fresh()->password));
        $this->assertSame('br-tanta', $keeper->fresh()->branch_id);
    }

    public function test_nobody_can_delete_or_demote_themselves(): void
    {
        $owner = $this->owner();

        $this->actingAs($owner)->deleteJson("/api/admin/users/{$owner->id}")->assertUnprocessable();
        $this->actingAs($owner)->putJson("/api/admin/users/{$owner->id}", ['role' => 'branch_manager'])
            ->assertUnprocessable();

        $this->assertNotSoftDeleted('users', ['id' => $owner->id]);
    }

    public function test_last_owner_cannot_be_deleted_or_demoted(): void
    {
        $owner = $this->owner();
        $admin = $this->admin();

        $this->actingAs($admin)->deleteJson("/api/admin/users/{$owner->id}")->assertUnprocessable();
        $this->actingAs($admin)->putJson("/api/admin/users/{$owner->id}", ['role' => 'admin'])
            ->assertUnprocessable();

        $this->assertNotSoftDeleted('users', ['id' => $owner->id]);
        $this->assertSame('owner', $owner->fresh()->role->value);
    }

    public function test_delete_soft_deletes_and_the_email_stays_reserved(): void
    {
        $keeper = $this->keeper();

        $this->actingAs($this->owner())->deleteJson("/api/admin/users/{$keeper->id}")->assertNoContent();
        $this->assertSoftDeleted('users', ['id' => $keeper->id]);

        // The users table has a plain unique index on email, so a
        // soft-deleted account keeps its email reserved (422, not a 500).
        $this->actingAs($this->owner())->postJson('/api/admin/users', [
            'full_name' => 'أمين بديل',
            'email' => 'keeper@waffer.test',
            'password' => 'Keeper123',
            'password_confirmation' => 'Keeper123',
            'role' => 'store_keeper',
            'branch_id' => 'br-tanta',
        ])->assertUnprocessable();
    }

    public function test_duplicate_email_is_rejected(): void
    {
        $this->actingAs($this->owner())->postJson('/api/admin/users', [
            'full_name' => 'مكرر',
            'email' => 'keeper@waffer.test',
            'password' => 'Keeper123',
            'password_confirmation' => 'Keeper123',
            'role' => 'store_keeper',
            'branch_id' => 'br-tanta',
        ])->assertUnprocessable();
    }
}
