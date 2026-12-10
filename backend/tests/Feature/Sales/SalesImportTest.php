<?php

namespace Tests\Feature\Sales;

use App\Models\SalesRecord;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SalesImportTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    private function manager(): User
    {
        return User::where('email', 'manager@waffer.test')->firstOrFail();
    }

    private function keeper(): User
    {
        return User::where('email', 'keeper@waffer.test')->firstOrFail();
    }

    public function test_preview_splits_valid_invalid_and_duplicates(): void
    {
        // One row duplicates a seeded Tanta sale (fries, 5 days ago, qty
        // 28 + (5 % 3) = 30); one row has an unknown dish; one is valid.
        $csv = "menu_item_id,qty,sold_on\n"
            ."d-fries,30,".now()->subDays(5)->toDateString()."\n"
            ."d-unknown,10,".now()->toDateString()."\n"
            ."d-caesar,7,".now()->toDateString()."\n";

        $response = $this->actingAs($this->manager())->postJson('/api/sales/import/preview', [
            'branch_id' => 'br-tanta',
            'csv' => $csv,
        ]);

        $response->assertOk()
            ->assertJsonPath('valid_count', 1)
            ->assertJsonPath('invalid_count', 1)
            ->assertJsonPath('duplicates_count', 1);
        $this->assertSame('d-caesar', $response->json('valid')[0]['menu_item_id']);
        $this->assertSame('d-fries', $response->json('duplicates')[0]['menu_item_id']);
        $this->assertStringContainsString('مش موجود', $response->json('invalid')[0]['errors'][0]);

        // Preview writes nothing.
        $this->assertSame(60, SalesRecord::count());
    }

    public function test_preview_flags_duplicate_within_the_file(): void
    {
        $csv = "menu_item_id,qty,sold_on\n"
            ."d-fries,11,".now()->toDateString()."\n"
            ."d-fries,11,".now()->toDateString()."\n";

        $response = $this->actingAs($this->manager())->postJson('/api/sales/import/preview', [
            'branch_id' => 'br-tanta',
            'csv' => $csv,
        ]);

        $response->assertOk()
            ->assertJsonPath('valid_count', 1)
            ->assertJsonPath('duplicates_count', 1);
    }

    public function test_preview_rejects_bad_header_and_bad_rows(): void
    {
        $response = $this->actingAs($this->manager())->postJson('/api/sales/import/preview', [
            'branch_id' => 'br-tanta',
            'csv' => "item,qty,date\nd-fries,5,2026-12-10\n",
        ]);

        $response->assertOk()
            ->assertJsonPath('valid_count', 0)
            ->assertJsonPath('invalid_count', 1);
    }

    public function test_commit_stores_valid_and_skips_duplicates_and_invalid(): void
    {
        $csv = "menu_item_id,qty,sold_on\n"
            ."d-fries,30,".now()->subDays(5)->toDateString()."\n"
            ."d-unknown,10,".now()->toDateString()."\n"
            ."d-caesar,7,".now()->toDateString()."\n"
            ."d-caesar,7,".now()->toDateString()."\n";

        $response = $this->actingAs($this->manager())->postJson('/api/sales/import', [
            'branch_id' => 'br-tanta',
            'csv' => $csv,
        ]);

        $response->assertCreated()
            ->assertJsonPath('import.imported', 1)
            ->assertJsonPath('import.skipped_duplicates', 2)
            ->assertJsonPath('import.invalid', 1);
        $this->assertSame(61, SalesRecord::count());
        $created = SalesRecord::find($response->json('import.imported_ids')[0]);
        $this->assertSame('d-caesar', $created->menu_item_id);
        $this->assertSame(70.0, $created->unit_price);
    }

    public function test_commit_is_idempotent_on_second_run(): void
    {
        $csv = "menu_item_id,qty,sold_on\nd-caesar,7,".now()->toDateString()."\n";
        $payload = ['branch_id' => 'br-tanta', 'csv' => $csv];

        $this->actingAs($this->manager())->postJson('/api/sales/import', $payload)
            ->assertCreated()
            ->assertJsonPath('import.imported', 1);

        // The same file again: the row is now a duplicate of the DB.
        $this->actingAs($this->manager())->postJson('/api/sales/import', $payload)
            ->assertCreated()
            ->assertJsonPath('import.imported', 0)
            ->assertJsonPath('import.skipped_duplicates', 1);
        $this->assertSame(61, SalesRecord::count());
    }

    public function test_only_manager_imports(): void
    {
        $payload = [
            'branch_id' => 'br-tanta',
            'csv' => "menu_item_id,qty,sold_on\nd-fries,5,".now()->toDateString()."\n",
        ];

        $this->actingAs($this->keeper())->postJson('/api/sales/import/preview', $payload)->assertForbidden();
        $this->actingAs($this->keeper())->postJson('/api/sales/import', $payload)->assertForbidden();
    }
}
