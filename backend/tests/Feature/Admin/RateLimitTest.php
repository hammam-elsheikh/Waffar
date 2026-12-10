<?php

namespace Tests\Feature\Admin;

use Database\Seeders\DatabaseSeeder;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Tests\TestCase;

class RateLimitTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);

        // The app's auth limiter is relaxed to 1000/min in testing so the
        // suite never trips on itself — tighten it here to prove the 429.
        RateLimiter::for('auth', fn (Request $request) => Limit::perMinute(3)->by($request->ip()));
    }

    protected function tearDown(): void
    {
        RateLimiter::for('auth', fn (Request $request) => Limit::perMinute(1000)->by($request->ip()));
        parent::tearDown();
    }

    public function test_burst_of_login_attempts_gets_429(): void
    {
        $payload = ['email' => 'owner@waffer.test', 'password' => 'wrong-password'];

        for ($i = 0; $i < 3; $i++) {
            $this->postJson('/api/auth/login', $payload)->assertUnauthorized();
        }

        $response = $this->postJson('/api/auth/login', $payload);
        $response->assertStatus(429);
        $this->assertSame('Too Many Attempts.', $response->json('message'));
    }

    public function test_successful_login_within_the_limit_still_works(): void
    {
        $this->postJson('/api/auth/login', ['email' => 'owner@waffer.test', 'password' => 'Waffer@123'])
            ->assertOk();
    }
}
