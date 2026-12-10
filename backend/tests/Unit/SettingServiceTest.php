<?php

namespace Tests\Unit;

use App\Models\Setting;
use App\Models\VarianceSnapshot;
use App\Models\WasteRecord;
use App\Services\SettingService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SettingServiceTest extends TestCase
{
    use RefreshDatabase;

    private function service(): SettingService
    {
        return app(SettingService::class);
    }

    public function test_defaults_come_from_the_code_constants_when_nothing_is_stored(): void
    {
        $this->assertSame(WasteRecord::AUTO_APPROVE_LIMIT, $this->service()->wasteAutoApproveLimit());
        $this->assertSame(VarianceSnapshot::TOLERANCE, $this->service()->varianceTolerance());
        $this->assertSame(480, $this->service()->sessionLifetimeMinutes());
        $this->assertSame(5.0, $this->service()->lowStockThreshold());
    }

    public function test_stored_values_override_the_defaults_with_type_casting(): void
    {
        Setting::create(['key' => 'waste_auto_approve_limit', 'value' => '100', 'type' => 'float']);
        Setting::create(['key' => 'variance_tolerance', 'value' => '0.1', 'type' => 'float']);
        Setting::create(['key' => 'session_lifetime_minutes', 'value' => '60', 'type' => 'int']);

        $service = $this->service();
        $this->assertSame(100.0, $service->wasteAutoApproveLimit());
        $this->assertSame(0.1, $service->varianceTolerance());
        $this->assertSame(60, $service->sessionLifetimeMinutes());
    }

    public function test_setting_the_same_key_twice_updates_it_in_place(): void
    {
        $service = $this->service();
        $service->set('waste_auto_approve_limit', 100);
        $service->set('waste_auto_approve_limit', 250);

        $this->assertSame(250.0, $service->wasteAutoApproveLimit());
        $this->assertSame(1, Setting::where('key', 'waste_auto_approve_limit')->count());
    }

    public function test_all_returns_every_known_key_with_its_source(): void
    {
        $all = collect($this->service()->all())->keyBy('key');

        $this->assertCount(4, $all);
        $this->assertSame('default', $all['waste_auto_approve_limit']['source']);

        $this->service()->set('waste_auto_approve_limit', 250);

        $all = collect($this->service()->all())->keyBy('key');
        $this->assertSame(250.0, $all['waste_auto_approve_limit']['value']);
        $this->assertSame('stored', $all['waste_auto_approve_limit']['source']);
    }

    public function test_unknown_keys_are_not_known(): void
    {
        $this->assertFalse(SettingService::isKnownKey('not_a_setting'));
        $this->assertTrue(SettingService::isKnownKey('waste_auto_approve_limit'));
    }
}
