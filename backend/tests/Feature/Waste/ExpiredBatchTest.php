<?php

namespace Tests\Feature\Waste;

use App\Enums\WasteStatus;
use App\Models\InventoryBatch;
use App\Models\InventoryMovement;
use App\Models\Notification;
use App\Models\User;
use App\Models\WasteRecord;
use App\Services\ExpiredBatchService;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ExpiredBatchTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    private function makeBatch(string $id, float $qty, int $expiresInDays, float $unitCost = 100): InventoryBatch
    {
        return InventoryBatch::create([
            'id' => $id,
            'ingredient_id' => 'm-chicken',
            'branch_id' => 'br-tanta',
            'qty_received' => $qty,
            'qty_remaining' => $qty,
            'unit_cost' => $unitCost,
            'expiry_date' => now()->addDays($expiresInDays)->toDateString(),
            'received_at' => now()->subDays(5),
        ]);
    }

    public function test_expired_batch_becomes_approved_waste_and_is_deducted(): void
    {
        $this->makeBatch('b-expired', 4, -1, 180);

        $result = app(ExpiredBatchService::class)->run();

        $this->assertSame(1, $result['batches']);
        $this->assertSame(720.0, $result['total_value']);
        $this->assertSame(0.0, (float) InventoryBatch::find('b-expired')->qty_remaining);

        $record = WasteRecord::where('reason_id', 'expired')
            ->where('notes', 'like', '%تلقائي%')
            ->firstOrFail();
        $this->assertSame(WasteStatus::Approved, $record->status);
        $this->assertNull($record->recorded_by);
        $this->assertSame(4.0, (float) $record->qty);
        $this->assertSame(720.0, (float) $record->gross_value);
        $this->assertNotNull($record->deducted_at);

        $movement = InventoryMovement::where('batch_id', 'b-expired')->firstOrFail();
        $this->assertSame(-4.0, (float) $movement->qty);
        $this->assertNull($movement->performed_by);
    }

    public function test_fresh_and_empty_batches_are_untouched(): void
    {
        $this->makeBatch('b-fresh', 4, 3);
        $this->makeBatch('b-empty', 0, -2);

        $result = app(ExpiredBatchService::class)->run();

        $this->assertSame(0, $result['batches']);
        $this->assertSame(4.0, (float) InventoryBatch::find('b-fresh')->qty_remaining);
    }

    public function test_second_run_does_not_double_log(): void
    {
        $this->makeBatch('b-expired', 2, -1);

        app(ExpiredBatchService::class)->run();
        $result = app(ExpiredBatchService::class)->run();

        $this->assertSame(0, $result['batches']);
        $this->assertSame(1, WasteRecord::where('notes', 'like', '%تلقائي%')->count());
    }

    public function test_owner_and_manager_are_notified_once_per_branch(): void
    {
        $this->makeBatch('b-expired-1', 1, -1);
        $this->makeBatch('b-expired-2', 2, -3);

        app(ExpiredBatchService::class)->run();

        $notification = Notification::where('title', 'like', '%هدر تلقائي%')->firstOrFail();
        $this->assertSame('br-tanta', $notification->branch_id);
        $this->assertContains('owner', $notification->audience);
        $this->assertContains('branch_manager', $notification->audience);
        $this->assertSame(1, Notification::where('title', 'like', '%هدر تلقائي%')->count());
    }

    public function test_dashboard_load_triggers_the_daily_sweep(): void
    {
        $this->makeBatch('b-expired', 3, -1);
        $owner = User::where('email', 'owner@waffer.test')->firstOrFail();

        $this->actingAs($owner)->getJson('/api/dashboard')->assertOk();

        $this->assertSame(0.0, (float) InventoryBatch::find('b-expired')->qty_remaining);
    }
}
