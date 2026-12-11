<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Database\Seeders\BranchSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Branch listing + session behaviour. One class matching the file name —
 * PHPUnit silently skips a test file whose class name differs, which is
 * how these tests previously never ran.
 */
class BranchAndSessionTest extends TestCase
{
    use RefreshDatabase;

    public function test_branches_are_public_and_listed(): void
    {
        $this->seed(BranchSeeder::class);

        $response = $this->getJson('/api/branches');

        $response->assertOk()
            ->assertJsonPath('branches.0.id', 'br-mahalla')
            ->assertJsonPath('branches.0.name', 'فرع المحلة الكبرى')
            ->assertJsonPath('branches.1.id', 'br-tanta')
            ->assertJsonPath('branches.1.name', 'فرع طنطا');
    }

    public function test_me_returns_the_authenticated_user(): void
    {
        $user = User::factory()->create(['email' => 'keeper@waffer.test']);

        $response = $this->actingAs($user)->getJson('/api/auth/me');

        $response->assertOk()->assertJsonPath('user.email', 'keeper@waffer.test');
    }

    public function test_me_returns_401_for_guests(): void
    {
        $this->getJson('/api/auth/me')
            ->assertUnauthorized()
            ->assertJsonPath('message', 'جلستك انتهت. سجّل دخولك تاني.');
    }

    public function test_protected_routes_return_401_for_guests_without_json_accept_header(): void
    {
        // A browser-like request (no Accept: application/json) used to 500:
        // Laravel built the guest redirect with route('login'), and no such
        // route exists in this API-only backend.
        $this->get('/api/auth/me')
            ->assertUnauthorized()
            ->assertJsonPath('message', 'جلستك انتهت. سجّل دخولك تاني.');

        $this->get('/api/dashboard')
            ->assertUnauthorized()
            ->assertJsonPath('message', 'جلستك انتهت. سجّل دخولك تاني.');
    }

    public function test_logout_returns_204_and_ends_the_session(): void
    {
        // Real session flow (login → logout → /me), like LoginTest:
        // actingAs() pins the guard user, so it cannot observe the
        // session actually ending.
        $this->seed(BranchSeeder::class);
        $user = User::factory()->create([
            'email' => 'keeper@waffer.test',
            'password' => 'Waffer@123',
            'branch_id' => 'br-tanta',
        ]);

        $this->postJson('/api/auth/login', [
            'email' => 'keeper@waffer.test',
            'password' => 'Waffer@123',
        ])->assertOk();
        $this->assertAuthenticatedAs($user);

        $this->postJson('/api/auth/logout')->assertNoContent();

        // Explicit web guard: the auth:sanctum middleware switched the
        // default guard to 'sanctum' for this process (see AuthService).
        $this->assertGuest('web');

        // Forget the resolved guards to simulate the next real HTTP
        // request (a fresh process in production): the Sanctum guard
        // otherwise keeps serving the user it resolved during logout.
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/auth/me')->assertUnauthorized();
    }

    public function test_logout_requires_authentication(): void
    {
        $this->postJson('/api/auth/logout')->assertUnauthorized();
    }
}
