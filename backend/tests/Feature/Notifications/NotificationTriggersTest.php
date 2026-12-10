<?php

namespace Tests\Feature\Notifications;

use App\Models\Notification;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Event notifications: the system creates them when something needs a
 * human decision — waste waiting for review, a count waiting for
 * approval, a count that was approved. Routine auto-approved waste
 * creates nothing.
 */
class NotificationTriggersTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    private function keeper(): User
    {
        return User::where('email', 'keeper@waffer.test')->firstOrFail();
    }

    private function manager(): User
    {
        return User::where('email', 'manager@waffer.test')->firstOrFail();
    }

    private function owner(): User
    {
        return User::where('email', 'owner@waffer.test')->firstOrFail();
    }

    public function test_big_waste_creates_review_notification(): void
    {
        $response = $this->actingAs($this->keeper())->postJson('/api/waste', [
            'branch_id' => 'br-tanta',
            'ingredient_id' => 'm-beef',
            'reason_id' => 'damaged',
            'qty' => 5,
        ]);

        $response->assertCreated()->assertJsonPath('waste.status', 'pending');
        $this->assertSame(7, Notification::count());

        $notification = Notification::query()->where('type', 'waste_review')->latest('id')->firstOrFail();
        $this->assertSame('br-tanta', $notification->branch_id);
        $this->assertSame('هدر جسيم محتاج مراجعة', $notification->title);
        $this->assertStringContainsString('لحم بقري', $notification->body);
        $this->assertStringContainsString('1,600', $notification->body);
        $this->assertSame('/waste', $notification->link);
        $this->assertSame(['owner', 'branch_manager'], $notification->audience);

        // The manager sees it in the bell; the keeper does not.
        $managerList = $this->actingAs($this->manager())->getJson('/api/notifications');
        $managerList->assertOk()->assertJsonPath('unread_count', 7);
        $keeperList = $this->actingAs($this->keeper())->getJson('/api/notifications');
        $keeperList->assertOk()->assertJsonPath('unread_count', 4);
    }

    public function test_small_waste_creates_no_notification(): void
    {
        $response = $this->actingAs($this->keeper())->postJson('/api/waste', [
            'branch_id' => 'br-tanta',
            'ingredient_id' => 'm-chicken',
            'reason_id' => 'expired',
            'qty' => 2,
        ]);

        $response->assertCreated()->assertJsonPath('waste.status', 'approved');
        $this->assertSame(6, Notification::count());
    }

    public function test_count_submit_creates_notification(): void
    {
        $create = $this->actingAs($this->keeper())->postJson('/api/stock-counts', [
            'branch_id' => 'br-tanta',
            'items' => [['ingredient_id' => 'm-tomato', 'counted_qty' => 20]],
        ]);
        $create->assertCreated();
        $countId = $create->json('stock_count.id');

        $submit = $this->actingAs($this->keeper())->postJson("/api/stock-counts/{$countId}/submit");
        $submit->assertOk()->assertJsonPath('stock_count.status', 'pending_approval');

        $this->assertSame(7, Notification::count());
        $notification = Notification::query()->where('type', 'count')->latest('id')->firstOrFail();
        $this->assertSame('جرد SC-89 مستني اعتمادك', $notification->title);
        $this->assertStringContainsString('فرع طنطا', $notification->body);
        $this->assertSame('/stock-counts', $notification->link);
        $this->assertSame(['owner', 'branch_manager'], $notification->audience);
    }

    public function test_count_approve_creates_keeper_notification(): void
    {
        $response = $this->actingAs($this->manager())->postJson('/api/stock-counts/sc-88/approve');

        $response->assertOk()->assertJsonPath('stock_count.status', 'approved');

        $this->assertSame(7, Notification::count());
        $notification = Notification::query()->where('type', 'count')->latest('id')->firstOrFail();
        $this->assertSame('تم اعتماد الجرد SC-88', $notification->title);
        $this->assertSame(['store_keeper'], $notification->audience);
        $this->assertSame('br-tanta', $notification->branch_id);

        // The keeper sees it; the manager does not (keeper-only audience).
        $keeperList = $this->actingAs($this->keeper())->getJson('/api/notifications');
        $types = collect($keeperList->json('notifications'))->pluck('title')->all();
        $this->assertContains('تم اعتماد الجرد SC-88', $types);

        $managerList = $this->actingAs($this->manager())->getJson('/api/notifications');
        $managerTitles = collect($managerList->json('notifications'))->pluck('title')->all();
        $this->assertNotContains('تم اعتماد الجرد SC-88', $managerTitles);
    }
}
