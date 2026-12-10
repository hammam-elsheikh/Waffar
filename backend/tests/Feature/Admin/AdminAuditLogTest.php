<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminAuditLogTest extends TestCase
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

    private function keeper(): User
    {
        return User::where('email', 'keeper@waffer.test')->firstOrFail();
    }

    public function test_audit_log_lists_rows_with_pagination_and_filters(): void
    {
        // Generate rows: a keeper login and an owner settings read is not
        // audited, so use logins (audited) for both actors.
        $this->postJson('/api/auth/login', ['email' => 'keeper@waffer.test', 'password' => 'Waffer@123'])
            ->assertOk();
        $this->postJson('/api/auth/login', ['email' => 'owner@waffer.test', 'password' => 'Waffer@123'])
            ->assertOk();

        $response = $this->actingAs($this->owner())->getJson('/api/admin/audit-log');
        $response->assertOk();
        $this->assertGreaterThanOrEqual(2, $response->json('audit_logs_count'));
        $this->assertArrayHasKey('pagination', $response->json());

        $actions = array_column($response->json('audit_logs'), 'action');
        $this->assertContains('auth.login', $actions);

        // Filter by action.
        $filtered = $this->actingAs($this->owner())->getJson('/api/admin/audit-log?action=auth.login');
        $this->assertNotEmpty($filtered->json('audit_logs'));
        $this->assertTrue(collect(array_column($filtered->json('audit_logs'), 'action'))
            ->every(fn ($action) => $action === 'auth.login'));

        // Filter by the keeper's branch (the actor's branch, not the row's).
        $byBranch = $this->actingAs($this->owner())->getJson('/api/admin/audit-log?branch_id=br-tanta');
        $emails = array_column($byBranch->json('audit_logs'), 'user_email');
        $this->assertContains('keeper@waffer.test', $emails);
        $this->assertNotContains('owner@waffer.test', $emails);

        // Filter by user.
        $byUser = $this->actingAs($this->owner())->getJson(
            '/api/admin/audit-log?user_id='.$this->keeper()->id,
        );
        $this->assertTrue(collect(array_column($byUser->json('audit_logs'), 'user_email'))
            ->every(fn ($email) => $email === 'keeper@waffer.test'));

        // Filter by date (today covers the rows just created).
        $today = now()->toDateString();
        $byDate = $this->actingAs($this->owner())->getJson(
            "/api/admin/audit-log?date_from={$today}&date_to={$today}",
        );
        $this->assertGreaterThanOrEqual(2, $byDate->json('audit_logs_count'));
    }

    public function test_non_admins_get_403_on_the_audit_log(): void
    {
        $this->actingAs($this->keeper())->getJson('/api/admin/audit-log')->assertForbidden();
    }
}
