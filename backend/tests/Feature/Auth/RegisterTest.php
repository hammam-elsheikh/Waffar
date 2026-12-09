<?php

namespace Tests\Feature\Auth;

use App\Enums\UserRole;
use App\Models\User;
use Database\Seeders\BranchSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class RegisterTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(BranchSeeder::class);
    }

    /** @return array<string, mixed> */
    private function payload(array $overrides = []): array
    {
        return array_merge([
            'full_name' => 'اختبار التسجيل',
            'email' => 'newkeeper@waffer.test',
            'password' => 'Secret123',
            'password_confirmation' => 'Secret123',
            'role' => UserRole::StoreKeeper->value,
            'branch_id' => 'br-tanta',
        ], $overrides);
    }

    public function test_registers_a_store_keeper(): void
    {
        $response = $this->postJson('/api/auth/register', $this->payload());

        $response->assertCreated()
            ->assertJsonPath('user.email', 'newkeeper@waffer.test')
            ->assertJsonPath('user.role', 'store_keeper')
            ->assertJsonPath('user.branch_name', 'فرع طنطا');

        $this->assertDatabaseHas('users', [
            'email' => 'newkeeper@waffer.test',
            'role' => 'store_keeper',
            'branch_id' => 'br-tanta',
        ]);
    }

    public function test_rejects_owner_registration(): void
    {
        $response = $this->postJson('/api/auth/register', $this->payload([
            'role' => UserRole::Owner->value,
            'branch_id' => null,
        ]));

        $response->assertUnprocessable()->assertJsonValidationErrors(['role']);
        $this->assertDatabaseMissing('users', ['email' => 'newkeeper@waffer.test']);
    }

    public function test_rejects_admin_registration(): void
    {
        $response = $this->postJson('/api/auth/register', $this->payload([
            'role' => UserRole::Admin->value,
            'branch_id' => null,
        ]));

        $response->assertUnprocessable()->assertJsonValidationErrors(['role']);
    }

    public function test_requires_a_branch_for_branch_roles(): void
    {
        $response = $this->postJson('/api/auth/register', $this->payload(['branch_id' => null]));

        $response->assertUnprocessable()->assertJsonValidationErrors(['branch_id']);
    }

    public function test_rejects_an_unknown_branch(): void
    {
        $response = $this->postJson('/api/auth/register', $this->payload(['branch_id' => 'br-nowhere']));

        $response->assertUnprocessable()->assertJsonValidationErrors(['branch_id']);
    }

    public function test_rejects_a_duplicate_email(): void
    {
        User::factory()->create(['email' => 'newkeeper@waffer.test']);

        $response = $this->postJson('/api/auth/register', $this->payload());

        $response->assertUnprocessable()->assertJsonValidationErrors(['email']);
    }

    public function test_rejects_a_weak_password(): void
    {
        $response = $this->postJson('/api/auth/register', $this->payload([
            'password' => 'abcdefgh',
            'password_confirmation' => 'abcdefgh',
        ]));

        $response->assertUnprocessable()->assertJsonValidationErrors(['password']);
    }
}
