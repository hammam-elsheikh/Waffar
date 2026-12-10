<?php

namespace Tests\Feature\Search;

use App\Models\Category;
use App\Models\Unit;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Global search (GET /api/search) reads the real tables — a material,
 * supplier or dish created through the API shows up, and the stock it
 * reports is the live FEFO sum for the resolved branch.
 */
class SearchTest extends TestCase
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

    private function admin(): User
    {
        return User::where('email', 'admin@waffer.test')->firstOrFail();
    }

    public function test_owner_search_all_branches_returns_live_stock(): void
    {
        $response = $this->actingAs($this->owner())->getJson('/api/search?q=دجاج');

        $response->assertOk();
        $materials = collect($response->json('materials'));
        $chicken = $materials->firstWhere('id', 'm-chicken');
        $this->assertNotNull($chicken);
        $this->assertSame('دجاج صدور', $chicken['name']);
        $this->assertSame('لحوم ودواجن', $chicken['category']);
        $this->assertSame('كجم', $chicken['base_unit']);
        $this->assertEquals(20, $chicken['par_level']);
        $this->assertEquals(46, $chicken['stock']); // 30 kg Tanta + 16 kg Mahalla
        $this->assertSame([], $response->json('suppliers'));
        $this->assertSame([], $response->json('menuItems'));
    }

    public function test_owner_search_single_branch_scopes_stock(): void
    {
        $response = $this->actingAs($this->owner())->getJson('/api/search?q=دجاج&branch_id=br-tanta');

        $response->assertOk();
        $chicken = collect($response->json('materials'))->firstWhere('id', 'm-chicken');
        $this->assertNotNull($chicken);
        $this->assertEquals(30, $chicken['stock']);
    }

    public function test_search_matches_category_and_supplier_names(): void
    {
        $vegetables = $this->actingAs($this->owner())->getJson('/api/search?q=خضار');
        $vegetables->assertOk();
        $this->assertSame(['m-onion', 'm-potato', 'm-tomato'], collect($vegetables->json('materials'))->pluck('id')->sort()->values()->all());

        $supplier = $this->actingAs($this->owner())->getJson('/api/search?q=النيل');
        $supplier->assertOk();
        $this->assertSame(['شركة النيل للتوريدات'], collect($supplier->json('suppliers'))->pluck('name')->all());
        $this->assertSame('01012345678', collect($supplier->json('suppliers'))->first()['phone']);
    }

    public function test_manager_branch_scoped_and_cross_branch_is_forbidden(): void
    {
        $own = $this->actingAs($this->manager())->getJson('/api/search?q=دجاج&branch_id=br-tanta');
        $own->assertOk();
        $this->assertEquals(30, collect($own->json('materials'))->firstWhere('id', 'm-chicken')['stock']);

        $this->actingAs($this->manager())->getJson('/api/search?q=دجاج&branch_id=br-mahalla')->assertForbidden();
        $this->actingAs($this->manager())->getJson('/api/search?q=دجاج&branch_id=all')->assertForbidden();
    }

    public function test_kitchen_gets_menu_names_with_no_price_key(): void
    {
        $response = $this->actingAs($this->kitchen())->getJson('/api/search?q=برجر');

        $response->assertOk();
        $menuItems = collect($response->json('menuItems'));
        $this->assertSame(['d-beef-burger', 'd-chicken-burger'], $menuItems->pluck('id')->sort()->values()->all());
        foreach ($menuItems as $item) {
            $this->assertArrayNotHasKey('price', $item);
        }

        // Kitchen still sees materials (خبز برجر matches by name).
        $this->assertSame(['m-bun'], collect($response->json('materials'))->pluck('id')->all());
    }

    public function test_keeper_and_admin_get_no_menu_items(): void
    {
        $keeper = $this->actingAs($this->keeper())->getJson('/api/search?q=برجر');
        $keeper->assertOk()->assertJsonPath('menuItems', []);
        $this->assertNotEmpty($keeper->json('materials'));

        $admin = $this->actingAs($this->admin())->getJson('/api/search?q=برجر');
        $admin->assertOk()->assertJsonPath('menuItems', []);
    }

    public function test_short_or_missing_query_is_rejected(): void
    {
        $this->actingAs($this->owner())->getJson('/api/search?q=د')->assertUnprocessable();
        $this->actingAs($this->owner())->getJson('/api/search')->assertUnprocessable();
    }

    public function test_query_with_no_matches_returns_three_empty_arrays(): void
    {
        $response = $this->actingAs($this->owner())->getJson('/api/search?q=لا-يوجد-شيء-بهذا-الاسم');

        $response->assertOk()->assertExactJson([
            'materials' => [],
            'suppliers' => [],
            'menuItems' => [],
        ]);
    }

    public function test_records_created_through_the_api_show_up_in_search(): void
    {
        $categoryId = Category::where('name', 'خضار')->firstOrFail()->id;
        $unitId = Unit::where('name', 'كجم')->firstOrFail()->id;

        $this->actingAs($this->owner())->postJson('/api/ingredients', [
            'name' => 'كزبرة خضراء',
            'category_id' => $categoryId,
            'base_unit_id' => $unitId,
            'par_level' => 5,
            'default_unit_cost' => 10,
        ])->assertCreated();

        $material = $this->actingAs($this->owner())->getJson('/api/search?q=كزبرة');
        $material->assertOk();
        $found = collect($material->json('materials'))->firstWhere('name', 'كزبرة خضراء');
        $this->assertNotNull($found);
        $this->assertEquals(0, $found['stock']); // no batches yet

        $this->actingAs($this->owner())->postJson('/api/suppliers', [
            'name' => 'شركة الأمل للتوريدات',
            'phone' => '01000000000',
        ])->assertCreated();

        $supplier = $this->actingAs($this->owner())->getJson('/api/search?q=الأمل');
        $supplier->assertOk();
        $this->assertSame(['شركة الأمل للتوريدات'], collect($supplier->json('suppliers'))->pluck('name')->all());

        $this->actingAs($this->manager())->postJson('/api/menu-items', [
            'name' => 'برجر مشروم',
            'category' => 'برجر',
            'price' => 135,
        ])->assertCreated();

        $dish = $this->actingAs($this->owner())->getJson('/api/search?q=مشروم');
        $dish->assertOk();
        $foundDish = collect($dish->json('menuItems'))->firstWhere('name', 'برجر مشروم');
        $this->assertNotNull($foundDish);
        $this->assertEquals(135, $foundDish['price']);
    }
}
