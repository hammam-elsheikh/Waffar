<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminSettingsTest extends TestCase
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

    private function keeper(): User
    {
        return User::where('email', 'keeper@waffer.test')->firstOrFail();
    }

    public function test_settings_return_defaults_when_nothing_is_stored(): void
    {
        $response = $this->actingAs($this->owner())->getJson('/api/admin/settings');

        $response->assertOk();
        $settings = collect($response->json('settings'))->keyBy('key');

        $this->assertSame(500.0, (float) $settings['waste_auto_approve_limit']['value']);
        $this->assertSame('default', $settings['waste_auto_approve_limit']['source']);
        $this->assertSame(0.03, (float) $settings['variance_tolerance']['value']);
        $this->assertSame(480, (int) $settings['session_lifetime_minutes']['value']);
        $this->assertSame(5.0, (float) $settings['low_stock_threshold']['value']);
    }

    public function test_settings_can_be_updated_and_unknown_keys_are_rejected(): void
    {
        $response = $this->actingAs($this->owner())->putJson('/api/admin/settings', [
            'waste_auto_approve_limit' => 100,
            'variance_tolerance' => 0.10,
        ]);

        $response->assertOk();
        $settings = collect($response->json('settings'))->keyBy('key');
        $this->assertSame(100.0, (float) $settings['waste_auto_approve_limit']['value']);
        $this->assertSame('stored', $settings['waste_auto_approve_limit']['source']);
        $this->assertSame(0.10, (float) $settings['variance_tolerance']['value']);

        $this->assertDatabaseHas('settings', ['key' => 'waste_auto_approve_limit', 'value' => '100']);

        $this->actingAs($this->owner())->putJson('/api/admin/settings', [
            'not_a_setting' => 1,
        ])->assertUnprocessable();

        $this->actingAs($this->owner())->putJson('/api/admin/settings', [
            'variance_tolerance' => 2,
        ])->assertUnprocessable();

        $this->actingAs($this->owner())->putJson('/api/admin/settings', [
            'waste_auto_approve_limit' => -5,
        ])->assertUnprocessable();
    }

    public function test_non_admins_get_403_on_settings(): void
    {
        $this->actingAs($this->keeper())->getJson('/api/admin/settings')->assertForbidden();
        $this->actingAs($this->keeper())->putJson('/api/admin/settings', [
            'waste_auto_approve_limit' => 1,
        ])->assertForbidden();
    }

    public function test_waste_log_follows_the_stored_auto_approve_limit(): void
    {
        // Chicken 2 kg at the 180 EGP FEFO cost = 360 EGP: auto-approved
        // under the default 500 limit, pending once the limit drops to 100.
        $this->actingAs($this->owner())->putJson('/api/admin/settings', [
            'waste_auto_approve_limit' => 100,
        ])->assertOk();

        $response = $this->actingAs($this->keeper())->postJson('/api/waste', [
            'branch_id' => 'br-tanta',
            'ingredient_id' => 'm-chicken',
            'reason_id' => 'expired',
            'qty' => 2,
        ]);

        $response->assertCreated();
        $this->assertSame('pending', $response->json('waste.status'));
        $this->assertSame(360.0, (float) $response->json('waste.gross_value'));
    }

    public function test_count_approval_follows_the_stored_variance_tolerance(): void
    {
        // Tomato counted 20 against a theoretical 22 = −9.09%: flagged at
        // the default 3% tolerance, unflagged once the tolerance is 10%.
        $this->actingAs($this->owner())->putJson('/api/admin/settings', [
            'variance_tolerance' => 0.10,
        ])->assertOk();

        $count = $this->actingAs($this->keeper())->postJson('/api/stock-counts', [
            'branch_id' => 'br-tanta',
            'items' => [['ingredient_id' => 'm-tomato', 'counted_qty' => 20]],
        ])->assertCreated()->json('stock_count');

        $this->actingAs($this->keeper())->postJson("/api/stock-counts/{$count['id']}/submit")->assertOk();

        $approved = $this->actingAs($this->owner())->postJson("/api/stock-counts/{$count['id']}/approve")
            ->assertOk()->json('stock_count');

        $item = $approved['items'][0];
        $this->assertSame(22.0, (float) $item['theoretical_qty']);
        $this->assertSame(-2.0, (float) $item['difference']);
        $this->assertFalse($item['exceeds_tolerance']);
    }
}
