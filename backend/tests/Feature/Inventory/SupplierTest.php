<?php

namespace Tests\Feature\Inventory;

use App\Models\Supplier;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SupplierTest extends TestCase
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

    public function test_suppliers_are_listed(): void
    {
        $response = $this->actingAs($this->keeper())->getJson('/api/suppliers');

        $response->assertOk();
        $this->assertCount(4, $response->json('suppliers'));
        $names = array_column($response->json('suppliers'), 'name');
        $this->assertContains('شركة النيل للتوريدات', $names);
        $this->assertContains('مزارع الدلتا للخضار', $names);
        $this->assertContains('ألبان الريف', $names);
        $this->assertContains('مخابز النور', $names);
    }

    public function test_supplier_can_be_created(): void
    {
        $response = $this->actingAs($this->keeper())->postJson('/api/suppliers', [
            'id' => 's-test',
            'name' => 'مورّد اختبار',
            'phone' => '01000000000',
            'email' => 'test@example.com',
        ]);

        $response->assertCreated()->assertJsonPath('supplier.id', 's-test');
        $this->assertDatabaseHas('suppliers', ['id' => 's-test']);
    }

    public function test_supplier_can_be_updated(): void
    {
        $response = $this->actingAs($this->keeper())->putJson('/api/suppliers/s-nile', [
            'phone' => '01099999999',
        ]);

        $response->assertOk()->assertJsonPath('supplier.phone', '01099999999');
    }

    public function test_supplier_with_orders_cannot_be_deleted(): void
    {
        $response = $this->actingAs($this->keeper())->deleteJson('/api/suppliers/s-nile');

        $response->assertUnprocessable();
        $this->assertDatabaseHas('suppliers', ['id' => 's-nile']);
    }

    public function test_unused_supplier_can_be_deleted(): void
    {
        Supplier::create(['id' => 's-test', 'name' => 'مورّد اختبار']);

        $this->actingAs($this->keeper())->deleteJson('/api/suppliers/s-test')->assertNoContent();
        $this->assertSoftDeleted('suppliers', ['id' => 's-test']);
    }

    public function test_kitchen_cannot_create_suppliers(): void
    {
        $this->actingAs($this->kitchen())->postJson('/api/suppliers', ['name' => 'مورّد'])
            ->assertForbidden();
    }
}
