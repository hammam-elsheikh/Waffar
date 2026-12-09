<?php

namespace Tests\Feature\Auth;

use App\Enums\UserRole;
use App\Models\Invitation;
use App\Models\User;
use Database\Seeders\BranchSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class InvitationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(BranchSeeder::class);
    }

    private function invite(array $overrides = []): Invitation
    {
        return Invitation::create(array_merge([
            'email' => 'owner2@waffer.test',
            'full_name' => 'أحمد المالك الجديد',
            'role' => UserRole::Owner,
            'branch_id' => null,
            'token_hash' => Invitation::hashToken('invite-owner-demo'),
            'expires_at' => now()->addDays(7),
        ], $overrides));
    }

    public function test_show_returns_the_invitation(): void
    {
        $this->invite();

        $response = $this->getJson('/api/auth/invitations/invite-owner-demo');

        $response->assertOk()
            ->assertJsonPath('email', 'owner2@waffer.test')
            ->assertJsonPath('full_name', 'أحمد المالك الجديد')
            ->assertJsonPath('role', 'owner');
    }

    public function test_show_returns_404_for_an_unknown_token(): void
    {
        $this->getJson('/api/auth/invitations/no-such-token')->assertNotFound();
    }

    public function test_show_returns_410_for_a_used_invitation(): void
    {
        $this->invite(['used_at' => now()]);

        $this->getJson('/api/auth/invitations/invite-owner-demo')->assertStatus(410);
    }

    public function test_show_returns_410_for_an_expired_invitation(): void
    {
        $this->invite(['expires_at' => now()->subDay()]);

        $this->getJson('/api/auth/invitations/invite-owner-demo')->assertStatus(410);
    }

    public function test_accept_creates_the_user_and_burns_the_invitation(): void
    {
        $invite = $this->invite();

        $response = $this->postJson('/api/auth/invitations/invite-owner-demo/accept', [
            'password' => 'Secret123',
            'password_confirmation' => 'Secret123',
        ]);

        $response->assertCreated()
            ->assertJsonPath('user.email', 'owner2@waffer.test')
            ->assertJsonPath('user.role', 'owner');

        $this->assertDatabaseHas('users', ['email' => 'owner2@waffer.test', 'role' => 'owner']);
        $this->assertNotNull($invite->fresh()->used_at);

        // The invitation cannot be used twice.
        $this->getJson('/api/auth/invitations/invite-owner-demo')->assertStatus(410);
    }

    public function test_accept_returns_409_when_the_email_is_already_registered(): void
    {
        User::factory()->create(['email' => 'owner2@waffer.test']);
        $this->invite();

        $response = $this->postJson('/api/auth/invitations/invite-owner-demo/accept', [
            'password' => 'Secret123',
            'password_confirmation' => 'Secret123',
        ]);

        $response->assertConflict();
    }

    public function test_accept_rejects_a_weak_password(): void
    {
        $this->invite();

        $response = $this->postJson('/api/auth/invitations/invite-owner-demo/accept', [
            'password' => 'abcdefgh',
            'password_confirmation' => 'abcdefgh',
        ]);

        $response->assertUnprocessable()->assertJsonValidationErrors(['password']);
    }
}
