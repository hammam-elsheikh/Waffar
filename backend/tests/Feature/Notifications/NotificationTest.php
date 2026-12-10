<?php

namespace Tests\Feature\Notifications;

use App\Models\Notification;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class NotificationTest extends TestCase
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

    private function manager(): User
    {
        return User::where('email', 'manager@waffer.test')->firstOrFail();
    }

    private function keeper(): User
    {
        return User::where('email', 'keeper@waffer.test')->firstOrFail();
    }

    private function kitchen(): User
    {
        return User::where('email', 'kitchen@waffer.test')->firstOrFail();
    }

    public function test_manager_sees_all_six_seeded_notifications(): void
    {
        $response = $this->actingAs($this->manager())->getJson('/api/notifications');

        $response->assertOk()
            ->assertJsonPath('notifications_count', 6)
            ->assertJsonPath('unread_count', 6);

        $types = collect($response->json('notifications'))->pluck('type')->all();
        $this->assertContains('waste_review', $types);
        $this->assertContains('expiry', $types);
    }

    public function test_keeper_sees_only_staff_notifications(): void
    {
        // Review + count notices go to owner/manager only; the other
        // four go to owner/manager/keeper.
        $response = $this->actingAs($this->keeper())->getJson('/api/notifications');

        $response->assertOk()
            ->assertJsonPath('notifications_count', 4)
            ->assertJsonPath('unread_count', 4);
        $types = collect($response->json('notifications'))->pluck('type')->all();
        $this->assertNotContains('waste_review', $types);
        $this->assertNotContains('count', $types);
    }

    public function test_kitchen_sees_no_notifications(): void
    {
        $response = $this->actingAs($this->kitchen())->getJson('/api/notifications');

        $response->assertOk()
            ->assertJsonPath('notifications_count', 0)
            ->assertJsonPath('unread_count', 0);
    }

    public function test_owner_sees_all_branches_when_requested(): void
    {
        $response = $this->actingAs($this->owner())->getJson('/api/notifications?branch_id=all');

        $response->assertOk()->assertJsonPath('notifications_count', 6);
    }

    public function test_branch_scoped_user_cannot_read_other_branch(): void
    {
        $this->actingAs($this->keeper())->getJson('/api/notifications?branch_id=br-mahalla')->assertForbidden();
        $this->actingAs($this->keeper())->getJson('/api/notifications?branch_id=all')->assertForbidden();
    }

    public function test_mark_one_read_then_all_read(): void
    {
        $first = Notification::orderBy('created_at', 'desc')->firstOrFail();

        $this->actingAs($this->manager())->postJson('/api/notifications/read', ['id' => $first->id])
            ->assertOk()
            ->assertJsonPath('unread_count', 5);

        $this->actingAs($this->manager())->postJson('/api/notifications/read', ['all' => true])
            ->assertOk()
            ->assertJsonPath('unread_count', 0);

        $this->assertSame(0, Notification::whereNull('read_at')->count());
    }

    public function test_mark_read_requires_id_or_all(): void
    {
        $this->actingAs($this->manager())->postJson('/api/notifications/read', [])
            ->assertUnprocessable();
    }

    public function test_mark_read_only_marks_visible_notifications(): void
    {
        // The keeper's "all read" must not touch the review/count
        // notices they cannot see.
        $this->actingAs($this->keeper())->postJson('/api/notifications/read', ['all' => true])
            ->assertOk()
            ->assertJsonPath('unread_count', 0);

        $this->assertSame(2, Notification::whereNull('read_at')->count());
    }
}
