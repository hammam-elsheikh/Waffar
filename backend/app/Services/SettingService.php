<?php

namespace App\Services;

use App\Models\Setting;
use App\Models\VarianceSnapshot;
use App\Models\WasteRecord;
use Illuminate\Support\Facades\Schema;

/**
 * Admin settings (Phase 5). The settings table holds overrides; the code
 * constants stay the single source of defaults, so no number is hardcoded
 * in two places:
 *
 * - waste_auto_approve_limit → WasteRecord::AUTO_APPROVE_LIMIT (500 EGP)
 * - variance_tolerance → VarianceSnapshot::TOLERANCE (3%, stored as 0.03)
 * - session_lifetime_minutes → config('session.lifetime') (480)
 * - low_stock_threshold → default par level for ingredients without one
 *
 * Values are cached for the request so report loops don't re-query.
 */
class SettingService
{
    /** @var array<string, mixed> */
    private array $cache = [];

    private bool $cacheLoaded = false;

    /**
     * The known keys: default value, type, and an Arabic label for the
     * admin page. Anything not listed here is rejected by the API.
     *
     * @return array<string, array{default: mixed, type: string, label: string}>
     */
    public static function definitions(): array
    {
        return [
            'waste_auto_approve_limit' => [
                'default' => WasteRecord::AUTO_APPROVE_LIMIT,
                'type' => 'float',
                'label' => 'حد الاعتماد التلقائي للهدر (جنيه)',
            ],
            'variance_tolerance' => [
                'default' => VarianceSnapshot::TOLERANCE,
                'type' => 'float',
                'label' => 'نسبة التسامح في الجرد (كسر، 0.03 = 3%)',
            ],
            'session_lifetime_minutes' => [
                'default' => (int) config('session.lifetime', 480),
                'type' => 'int',
                'label' => 'مدة الجلسة (دقيقة)',
            ],
            'low_stock_threshold' => [
                'default' => 5.0,
                'type' => 'float',
                'label' => 'حد المخزون المنخفض الافتراضي (كمية، عند غياب حد الصنف)',
            ],
        ];
    }

    public static function isKnownKey(string $key): bool
    {
        return array_key_exists($key, self::definitions());
    }

    /** All known settings with their effective value and source. */
    public function all(): array
    {
        $rows = $this->stored();

        return array_map(function (array $definition, string $key) use ($rows) {
            $stored = $rows[$key] ?? null;

            return [
                'key' => $key,
                'value' => $stored !== null ? $this->cast($stored['value'], $stored['type']) : $definition['default'],
                'type' => $definition['type'],
                'label' => $definition['label'],
                'source' => $stored !== null ? 'stored' : 'default',
            ];
        }, self::definitions(), array_keys(self::definitions()));
    }

    public function get(string $key, mixed $default = null): mixed
    {
        $rows = $this->stored();

        if (! isset($rows[$key])) {
            return $default ?? self::definitions()[$key]['default'] ?? null;
        }

        return $this->cast($rows[$key]['value'], $rows[$key]['type']);
    }

    public function getFloat(string $key, float $default): float
    {
        return (float) $this->get($key, $default);
    }

    public function getInt(string $key, int $default): int
    {
        return (int) $this->get($key, $default);
    }

    /** The effective waste auto-approve limit (setting or the 500 EGP constant). */
    public function wasteAutoApproveLimit(): float
    {
        return $this->getFloat('waste_auto_approve_limit', WasteRecord::AUTO_APPROVE_LIMIT);
    }

    /** The effective variance tolerance (setting or the 3% constant). */
    public function varianceTolerance(): float
    {
        return $this->getFloat('variance_tolerance', VarianceSnapshot::TOLERANCE);
    }

    /** The effective session lifetime in minutes (setting or config). */
    public function sessionLifetimeMinutes(): int
    {
        return $this->getInt('session_lifetime_minutes', (int) config('session.lifetime', 480));
    }

    /** Default par level for ingredients without one. */
    public function lowStockThreshold(): float
    {
        return $this->getFloat('low_stock_threshold', 5.0);
    }

    public function set(string $key, mixed $value): Setting
    {
        $definition = self::definitions()[$key];
        $stored = $this->castToString($value, $definition['type']);

        $setting = Setting::updateOrCreate(
            ['key' => $key],
            ['value' => $stored, 'type' => $definition['type']],
        );

        unset($this->cache[$key]);

        return $setting;
    }

    /** @param array<string, mixed> $values */
    public function setMany(array $values): void
    {
        foreach ($values as $key => $value) {
            $this->set($key, $value);
        }
    }

    /** @return array<string, array{value: string, type: string}> */
    private function stored(): array
    {
        if ($this->cacheLoaded) {
            return $this->cache;
        }

        $this->cache = [];

        if ($this->tableExists()) {
            foreach (Setting::all() as $setting) {
                $this->cache[$setting->key] = ['value' => $setting->value, 'type' => $setting->type];
            }
        }

        $this->cacheLoaded = true;

        return $this->cache;
    }

    private function tableExists(): bool
    {
        try {
            return Schema::hasTable('settings');
        } catch (\Throwable) {
            return false;
        }
    }

    private function cast(string $value, string $type): mixed
    {
        return match ($type) {
            'float' => (float) $value,
            'int' => (int) $value,
            'bool' => $value === '1' || $value === 'true',
            default => $value,
        };
    }

    private function castToString(mixed $value, string $type): string
    {
        return match ($type) {
            'float' => (string) (float) $value,
            'int' => (string) (int) $value,
            'bool' => $value ? '1' : '0',
            default => (string) $value,
        };
    }
}
