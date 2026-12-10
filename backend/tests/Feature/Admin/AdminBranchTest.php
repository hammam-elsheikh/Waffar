<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminBranchTest extends TestCase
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

    public function test_owner_and_admin_list_all_branches_managers_see_only_theirs(): void
    {
        $this->actingAs($this->owner())->getJson('/api/admin/branches')
            ->assertOk()->assertJsonCount(2, 'branches');
        $this->actingAs($this->admin())->getJson('/api/admin/branches')->assertOk();
        $this->actingAs($this->manager())->getJson('/api/admin/branches')
            ->assertOk()->assertJsonCount(1, 'branches')
            ->assertJsonPath('branches.0.id', 'br-tanta');
    }

    public function test_branch_can_be_created_renamed_and_deleted_when_unused(): void
    {
        $this->actingAs($this->owner())->postJson('/api/admin/branches', [
            'id' => 'br-cairo',
            'name' => 'فرع القاهرة',
        ])->assertCreated()->assertJsonPath('branch.id', 'br-cairo');

        $this->actingAs($this->admin())->putJson('/api/admin/branches/br-cairo', [
            'name' => 'فرع القاهرة الجديدة',
        ])->assertOk()->assertJsonPath('branch.name', 'فرع القاهرة الجديدة');

        $this->actingAs($this->owner())->deleteJson('/api/admin/branches/br-cairo')->assertNoContent();
        $this->assertSoftDeleted('branches', ['id' => 'br-cairo']);
    }

    public function test_branch_id_must_look_like_br_slug_and_be_unique(): void
    {
        $this->actingAs($this->owner())->postJson('/api/admin/branches', [
            'id' => 'cairo',
            'name' => 'فرع القاهرة',
        ])->assertUnprocessable();

        $this->actingAs($this->owner())->postJson('/api/admin/branches', [
            'id' => 'br-tanta',
            'name' => 'مكرر',
        ])->assertUnprocessable();
    }

    public function test_used_branch_cannot_be_deleted(): void
    {
        // Tanta has users, stock batches and open purchase orders.
        $this->actingAs($this->owner())->deleteJson('/api/admin/branches/br-tanta')
            ->assertUnprocessable();
        $this->assertNotSoftDeleted('branches', ['id' => 'br-tanta']);

        // Mahalla has batches and an open purchase order.
        $this->actingAs($this->owner())->deleteJson('/api/admin/branches/br-mahalla')
            ->assertUnprocessable();
    }

    public function test_public_branch_list_excludes_soft_deleted_branches(): void
    {
        $this->actingAs($this->owner())->postJson('/api/admin/branches', [
            'id' => 'br-temp',
            'name' => 'فرع مؤقت',
        ])->assertCreated();

        $this->actingAs($this->owner())->deleteJson('/api/admin/branches/br-temp')->assertNoContent();

        $response = $this->getJson('/api/branches');
        $response->assertOk();
        $ids = array_column($response->json('branches'), 'id');
        $this->assertNotContains('br-temp', $ids);
        $this->assertContains('br-tanta', $ids);
    }
}
