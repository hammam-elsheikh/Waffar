<?php

namespace Tests\Feature\Inventory;

use App\Models\Unit;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class UnitTest extends TestCase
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

    private function kitchen(): User
    {
        return User::where('email', 'kitchen@waffer.test')->firstOrFail();
    }

    public function test_units_are_listed(): void
    {
        $response = $this->actingAs($this->keeper())->getJson('/api/units');

        $response->assertOk();
        $names = array_column($response->json('units'), 'name');
        $this->assertContains('كجم', $names);
        $this->assertContains('لتر', $names);
        $this->assertContains('قطعة', $names);
    }

    public function test_unit_can_be_created(): void
    {
        $response = $this->actingAs($this->keeper())->postJson('/api/units', ['name' => 'علبة']);

        $response->assertCreated()->assertJsonPath('unit.name', 'علبة');
        $this->assertDatabaseHas('units', ['name' => 'علبة']);
    }

    public function test_duplicate_unit_name_is_rejected(): void
    {
        $response = $this->actingAs($this->keeper())->postJson('/api/units', ['name' => 'كجم']);

        $response->assertUnprocessable()->assertJsonValidationErrors(['name']);
    }

    public function test_unit_in_use_cannot_be_deleted(): void
    {
        $kg = Unit::where('name', 'كجم')->firstOrFail();

        $response = $this->actingAs($this->keeper())->deleteJson("/api/units/{$kg->id}");

        $response->assertUnprocessable();
        $this->assertDatabaseHas('units', ['id' => $kg->id]);
    }

    public function test_unused_unit_can_be_deleted(): void
    {
        $unit = Unit::create(['name' => 'علبة']);

        $this->actingAs($this->keeper())->deleteJson("/api/units/{$unit->id}")->assertNoContent();
        $this->assertSoftDeleted('units', ['id' => $unit->id]);
    }

    public function test_kitchen_cannot_create_units(): void
    {
        $this->actingAs($this->kitchen())->postJson('/api/units', ['name' => 'علبة'])->assertForbidden();
    }

    public function test_categories_and_conversions_are_listed(): void
    {
        $categories = $this->actingAs($this->keeper())->getJson('/api/categories');
        $categories->assertOk();
        $this->assertCount(6, $categories->json('categories'));

        $conversions = $this->actingAs($this->keeper())->getJson('/api/unit-conversions');
        $conversions->assertOk();
        $this->assertCount(4, $conversions->json('unit_conversions'));
        $kgToGram = collect($conversions->json('unit_conversions'))
            ->firstWhere('from_unit', 'كجم');
        $this->assertSame('جم', $kgToGram['to_unit']);
        $this->assertSame(1000, $kgToGram['factor']);
    }
}
