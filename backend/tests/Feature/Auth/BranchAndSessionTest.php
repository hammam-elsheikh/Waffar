<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Database\Seeders\BranchSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class BranchTest extends TestCase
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
}

class SessionTest extends TestCase
{
    use RefreshDatabase;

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

    public function test_logout_returns_204_and_ends_the_session(): void
    {
        $user = User::factory()->create();

        $response = $this->actingAs($user)->postJson('/api/auth/logout');

        $response->assertNoContent();
        $this->assertGuest();
    }

    public function test_logout_requires_authentication(): void
    {
        $this->postJson('/api/auth/logout')->assertUnauthorized();
    }
}
