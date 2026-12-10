<?php

namespace Tests\Unit;

use App\Services\SalesService;
use Tests\TestCase;

/** CSV parsing is pure — no database needed for these. */
class CsvImportTest extends TestCase
{
    private function service(): SalesService
    {
        return app(SalesService::class);
    }

    public function test_parse_valid_csv(): void
    {
        $csv = "menu_item_id,qty,sold_on\nd-chicken-burger,40,2026-12-09\nd-fries,25,2026-12-09\n";
        $parsed = $this->service()->parseCsv($csv);

        $this->assertSame([], $parsed['parse_errors']);
        $this->assertSame([
            ['line' => 2, 'menu_item_id' => 'd-chicken-burger', 'qty' => 40.0, 'sold_on' => '2026-12-09'],
            ['line' => 3, 'menu_item_id' => 'd-fries', 'qty' => 25.0, 'sold_on' => '2026-12-09'],
        ], $parsed['rows']);
    }

    public function test_parse_rejects_wrong_header(): void
    {
        $parsed = $this->service()->parseCsv("item,qty,date\nd-fries,25,2026-12-09\n");

        $this->assertSame([], $parsed['rows']);
        $this->assertSame(1, $parsed['parse_errors'][0]['line']);
        $this->assertStringContainsString('menu_item_id,qty,sold_on', $parsed['parse_errors'][0]['errors'][0]);
    }

    public function test_parse_rejects_empty_file(): void
    {
        $parsed = $this->service()->parseCsv('');

        $this->assertSame([], $parsed['rows']);
        $this->assertCount(1, $parsed['parse_errors']);
    }

    public function test_parse_flags_short_rows_and_skips_blank_lines(): void
    {
        $csv = "menu_item_id,qty,sold_on\nd-fries,25\n\nd-caesar,9,2026-12-09\n";
        $parsed = $this->service()->parseCsv($csv);

        $this->assertCount(1, $parsed['rows']);
        $this->assertSame(2, $parsed['parse_errors'][0]['line']);
        $this->assertSame(4, $parsed['rows'][0]['line']);
    }

    public function test_parse_keeps_non_numeric_qty_for_validation(): void
    {
        $parsed = $this->service()->parseCsv("menu_item_id,qty,sold_on\nd-fries,abc,2026-12-09\n");

        $this->assertNull($parsed['rows'][0]['qty']);
        $this->assertSame('d-fries', $parsed['rows'][0]['menu_item_id']);
    }
}
