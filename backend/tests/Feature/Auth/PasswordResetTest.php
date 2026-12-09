<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use App\Notifications\ResetPasswordLink;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Tests\TestCase;

class PasswordResetTest extends TestCase
{
    use RefreshDatabase;

    public function test_forgot_password_sends_a_link_for_a_known_email(): void
    {
        Notification::fake();
        $user = User::factory()->create(['email' => 'keeper@waffer.test']);

        $response = $this->postJson('/api/auth/forgot-password', ['email' => 'keeper@waffer.test']);

        $response->assertOk();
        Notification::assertSentTo($user, ResetPasswordLink::class);
    }

    public function test_forgot_password_always_succeeds_even_for_unknown_email(): void
    {
        Notification::fake();

        $response = $this->postJson('/api/auth/forgot-password', ['email' => 'nobody@waffer.test']);

        $response->assertOk();
        Notification::assertNothingSent();
    }

    public function test_verify_returns_the_email_for_a_valid_token(): void
    {
        $user = User::factory()->create(['email' => 'keeper@waffer.test']);
        $token = Password::createToken($user);

        $response = $this->getJson("/api/auth/password-reset/{$token}");

        $response->assertOk()->assertJsonPath('email', 'keeper@waffer.test');
    }

    public function test_verify_returns_404_for_an_unknown_token(): void
    {
        $response = $this->getJson('/api/auth/password-reset/no-such-token');

        $response->assertNotFound();
    }

    public function test_verify_returns_410_for_an_expired_token(): void
    {
        $user = User::factory()->create(['email' => 'keeper@waffer.test']);
        $token = Password::createToken($user);
        DB::table('password_reset_tokens')
            ->where('email', $user->email)
            ->update(['created_at' => now()->subHours(2)]);

        $response = $this->getJson("/api/auth/password-reset/{$token}");

        $response->assertStatus(410);
    }

    public function test_reset_changes_the_password_and_burns_the_token(): void
    {
        $user = User::factory()->create([
            'email' => 'keeper@waffer.test',
            'password' => 'Waffer@123',
        ]);
        $token = Password::createToken($user);

        $response = $this->postJson('/api/auth/reset-password', [
            'token' => $token,
            'password' => 'NewSecret1',
            'password_confirmation' => 'NewSecret1',
        ]);

        $response->assertOk()->assertJsonPath('user.email', 'keeper@waffer.test');

        // The new password works, and the token cannot be reused.
        $this->postJson('/api/auth/login', [
            'email' => 'keeper@waffer.test',
            'password' => 'NewSecret1',
        ])->assertOk();
        $this->getJson("/api/auth/password-reset/{$token}")->assertNotFound();
    }

    public function test_reset_rejects_a_weak_password(): void
    {
        $user = User::factory()->create(['email' => 'keeper@waffer.test']);
        $token = Password::createToken($user);

        $response = $this->postJson('/api/auth/reset-password', [
            'token' => $token,
            'password' => '12345678',
            'password_confirmation' => '12345678',
        ]);

        $response->assertUnprocessable()->assertJsonValidationErrors(['password']);
    }
}
