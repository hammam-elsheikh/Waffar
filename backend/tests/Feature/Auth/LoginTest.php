<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Database\Seeders\BranchSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class LoginTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(BranchSeeder::class);
    }

    public function test_login_succeeds_with_valid_credentials(): void
    {
        $user = User::factory()->create([
            'email' => 'keeper@waffer.test',
            'password' => 'Waffer@123',
            'branch_id' => 'br-tanta',
        ]);

        $response = $this->postJson('/api/auth/login', [
            'email' => 'keeper@waffer.test',
            'password' => 'Waffer@123',
        ]);

        $response->assertOk()
            ->assertJsonPath('user.email', 'keeper@waffer.test')
            ->assertJsonPath('user.role', 'store_keeper')
            ->assertJsonPath('user.branch_id', 'br-tanta')
            ->assertJsonPath('user.branch_name', 'فرع طنطا');
        $this->assertAuthenticatedAs($user);
    }

    public function test_login_rejects_wrong_password(): void
    {
        User::factory()->create([
            'email' => 'keeper@waffer.test',
            'password' => 'Waffer@123',
        ]);

        $response = $this->postJson('/api/auth/login', [
            'email' => 'keeper@waffer.test',
            'password' => 'WrongPass1',
        ]);

        $response->assertUnauthorized()
            ->assertJsonPath('message', 'البريد الإلكتروني أو كلمة المرور غير صحيحة.');
        $this->assertGuest();
    }

    public function test_login_rejects_unknown_email(): void
    {
        $response = $this->postJson('/api/auth/login', [
            'email' => 'nobody@waffer.test',
            'password' => 'Waffer@123',
        ]);

        $response->assertUnauthorized();
        $this->assertGuest();
    }

    public function test_login_validates_input(): void
    {
        $response = $this->postJson('/api/auth/login', ['email' => 'not-an-email']);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['email', 'password']);
    }
}
