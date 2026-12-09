<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ProfileTest extends TestCase
{
    use RefreshDatabase;

    public function test_update_changes_the_full_name(): void
    {
        $user = User::factory()->create(['full_name' => 'الاسم القديم']);

        $response = $this->actingAs($user)->putJson('/api/auth/profile', [
            'full_name' => 'الاسم الجديد',
        ]);

        $response->assertOk()->assertJsonPath('user.full_name', 'الاسم الجديد');
        $this->assertDatabaseHas('users', ['id' => $user->id, 'full_name' => 'الاسم الجديد']);
    }

    public function test_update_rejects_a_short_name(): void
    {
        $user = User::factory()->create();

        $response = $this->actingAs($user)->putJson('/api/auth/profile', ['full_name' => 'ab']);

        $response->assertUnprocessable()->assertJsonValidationErrors(['full_name']);
    }

    public function test_update_requires_authentication(): void
    {
        $this->putJson('/api/auth/profile', ['full_name' => 'الاسم الجديد'])
            ->assertUnauthorized()
            ->assertJsonPath('message', 'جلستك انتهت. سجّل دخولك تاني.');
    }

    public function test_change_password_succeeds(): void
    {
        $user = User::factory()->create(['password' => 'Waffer@123']);

        $response = $this->actingAs($user)->putJson('/api/auth/password', [
            'current_password' => 'Waffer@123',
            'password' => 'NewSecret1',
            'password_confirmation' => 'NewSecret1',
        ]);

        $response->assertOk();

        $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'NewSecret1',
        ])->assertOk();
    }

    public function test_change_password_rejects_a_wrong_current_password(): void
    {
        $user = User::factory()->create(['password' => 'Waffer@123']);

        $response = $this->actingAs($user)->putJson('/api/auth/password', [
            'current_password' => 'WrongPass1',
            'password' => 'NewSecret1',
            'password_confirmation' => 'NewSecret1',
        ]);

        $response->assertUnprocessable()->assertJsonValidationErrors(['current_password']);
    }

    public function test_change_password_rejects_a_weak_new_password(): void
    {
        $user = User::factory()->create(['password' => 'Waffer@123']);

        $response = $this->actingAs($user)->putJson('/api/auth/password', [
            'current_password' => 'Waffer@123',
            'password' => 'abcdefgh',
            'password_confirmation' => 'abcdefgh',
        ]);

        $response->assertUnprocessable()->assertJsonValidationErrors(['password']);
    }
}
