<?php

namespace Tests\Feature\Admin;

use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Notifications\SendQueuedNotifications;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

class QueuedMailTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_password_reset_mail_is_dispatched_to_the_queue(): void
    {
        Queue::fake();

        $this->postJson('/api/auth/forgot-password', ['email' => 'owner@waffer.test'])->assertOk();

        // The reset notification implements ShouldQueue, so it is pushed
        // as a SendQueuedNotifications job (database queue in production)
        // instead of being sent synchronously.
        Queue::assertPushed(SendQueuedNotifications::class, 1);
    }

    public function test_forgot_password_for_unknown_email_dispatches_nothing(): void
    {
        Queue::fake();

        $this->postJson('/api/auth/forgot-password', ['email' => 'nobody@waffer.test'])->assertOk();

        Queue::assertNotPushed(SendQueuedNotifications::class);
    }
}
