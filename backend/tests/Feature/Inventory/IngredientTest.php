<?php

namespace Tests\Feature\Inventory;

use App\Models\Category;
use App\Models\Ingredient;
use App\Models\Unit;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class IngredientTest extends TestCase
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

    private function categoryId(): int
    {
        return Category::where('name', 'خضار')->firstOrFail()->id;
    }

    private function unitId(): int
    {
        return Unit::where('name', 'كجم')->firstOrFail()->id;
    }

    public function test_ingredients_are_listed_with_stock(): void
    {
        $response = $this->actingAs($this->keeper())->getJson('/api/ingredients?branch_id=br-tanta');

        $response->assertOk();
        $ingredients = $response->json('ingredients');
        $this->assertCount(12, $ingredients);
        $chicken = collect($ingredients)->firstWhere('id', 'm-chicken');
        $this->assertSame(30, $chicken['stock']);
        $this->assertSame(180, $chicken['unit_cost']);
        $this->assertSame(5310, $chicken['value']);
        $this->assertFalse($chicken['below_par']);
    }

    public function test_kitchen_listing_has_no_money_fields(): void
    {
        $response = $this->actingAs($this->kitchen())->getJson('/api/ingredients?branch_id=br-tanta');

        $response->assertOk();
        $this->assertStringNotContainsString('unit_cost', json_encode($response->json('ingredients')));
        $this->assertStringNotContainsString('"value"', json_encode($response->json('ingredients')));
    }

    public function test_ingredient_can_be_created(): void
    {
        $response = $this->actingAs($this->keeper())->postJson('/api/ingredients', [
            'id' => 'm-cucumber',
            'name' => 'خيار',
            'category_id' => $this->categoryId(),
            'base_unit_id' => $this->unitId(),
            'par_level' => 15,
            'default_unit_cost' => 10,
        ]);

        $response->assertCreated()
            ->assertJsonPath('ingredient.id', 'm-cucumber')
            ->assertJsonPath('ingredient.name', 'خيار')
            ->assertJsonPath('ingredient.stock', 0)
            ->assertJsonPath('ingredient.below_par', true);

        $this->assertDatabaseHas('ingredients', ['id' => 'm-cucumber']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'inventory.ingredient.created']);
    }

    public function test_ingredient_creation_validates_input(): void
    {
        $response = $this->actingAs($this->keeper())->postJson('/api/ingredients', [
            'name' => 'خ',
            'category_id' => 9999,
            'par_level' => -1,
        ]);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['name', 'category_id', 'base_unit_id', 'par_level', 'default_unit_cost']);
    }

    public function test_ingredient_can_be_updated(): void
    {
        $response = $this->actingAs($this->keeper())->putJson('/api/ingredients/m-tomato', [
            'par_level' => 25,
        ]);

        $response->assertOk()->assertJsonPath('ingredient.par_level', 25);
        $this->assertDatabaseHas('ingredients', ['id' => 'm-tomato', 'par_level' => 25]);
    }

    public function test_ingredient_with_stock_cannot_be_deleted(): void
    {
        $response = $this->actingAs($this->keeper())->deleteJson('/api/ingredients/m-chicken');

        $response->assertUnprocessable();
        $this->assertDatabaseHas('ingredients', ['id' => 'm-chicken']);
    }

    public function test_ingredient_without_stock_can_be_deleted(): void
    {
        Ingredient::create([
            'id' => 'm-test',
            'name' => 'اختبار',
            'category_id' => $this->categoryId(),
            'base_unit_id' => $this->unitId(),
            'par_level' => 1,
            'default_unit_cost' => 1,
        ]);

        $this->actingAs($this->keeper())->deleteJson('/api/ingredients/m-test')->assertNoContent();
        $this->assertSoftDeleted('ingredients', ['id' => 'm-test']);
    }

    public function test_kitchen_cannot_create_ingredients(): void
    {
        $response = $this->actingAs($this->kitchen())->postJson('/api/ingredients', [
            'name' => 'خيار',
            'category_id' => $this->categoryId(),
            'base_unit_id' => $this->unitId(),
            'par_level' => 15,
            'default_unit_cost' => 10,
        ]);

        $response->assertForbidden();
    }

    public function test_ingredients_require_authentication(): void
    {
        $this->getJson('/api/ingredients')->assertUnauthorized();
    }
}
