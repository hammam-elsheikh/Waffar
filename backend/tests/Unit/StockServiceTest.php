<?php

namespace Tests\Unit;

use App\Enums\MovementType;
use App\Models\Ingredient;
use App\Models\InventoryBatch;
use App\Models\User;
use App\Services\StockService;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class StockServiceTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    private function stock(): StockService
    {
        return app(StockService::class);
    }

    private function keeper(): User
    {
        return User::where('email', 'keeper@waffer.test')->firstOrFail();
    }

    public function test_stock_is_computed_from_batches(): void
    {
        $this->assertSame(30.0, $this->stock()->stockForIngredient('m-chicken', 'br-tanta'));
        $this->assertSame(46.0, $this->stock()->stockForIngredient('m-chicken', null));
        $this->assertSame(18610.0, $this->stock()->inventoryValue('br-tanta'));
        $this->assertSame(29692.0, $this->stock()->inventoryValue(null));
    }

    public function test_fefo_deduction_takes_the_earliest_expiry_first(): void
    {
        $ingredient = Ingredient::findOrFail('m-chicken');

        $deductions = $this->stock()->deductFefo(
            $ingredient,
            'br-tanta',
            15,
            MovementType::Consumption,
            $this->keeper(),
            'test',
            '1',
        );

        // b-01 (expires in 2 days) is emptied first, then 3 from b-02.
        $this->assertCount(2, $deductions);
        $this->assertSame('b-01', $deductions[0]['batch']->id);
        $this->assertSame(12.0, $deductions[0]['qty']);
        $this->assertSame('b-02', $deductions[1]['batch']->id);
        $this->assertSame(3.0, $deductions[1]['qty']);

        $this->assertSame(15.0, $this->stock()->stockForIngredient('m-chicken', 'br-tanta'));
        $this->assertDatabaseHas('inventory_batches', ['id' => 'b-01', 'qty_remaining' => 0]);
        $this->assertDatabaseHas('inventory_batches', ['id' => 'b-02', 'qty_remaining' => 15]);
        $this->assertDatabaseHas('inventory_movements', [
            'batch_id' => 'b-01', 'type' => 'consumption', 'qty' => -12,
        ]);
        $this->assertDatabaseHas('inventory_movements', [
            'batch_id' => 'b-02', 'type' => 'consumption', 'qty' => -3,
        ]);
    }

    public function test_fefo_deduction_fails_when_stock_is_insufficient(): void
    {
        $ingredient = Ingredient::findOrFail('m-chicken');

        try {
            $this->stock()->deductFefo(
                $ingredient,
                'br-tanta',
                31,
                MovementType::Consumption,
                $this->keeper(),
            );
            $this->fail('Expected a ValidationException for insufficient stock.');
        } catch (ValidationException) {
            // Nothing was deducted: the failed attempt is atomic.
            $this->assertSame(30.0, $this->stock()->stockForIngredient('m-chicken', 'br-tanta'));
            $this->assertDatabaseMissing('inventory_movements', [
                'ingredient_id' => 'm-chicken',
                'type' => 'consumption',
            ]);
        }
    }

    public function test_batch_status_thresholds_match_the_frontend(): void
    {
        $stock = $this->stock();

        $this->assertSame('critical', $stock->batchStatus(
            InventoryBatch::findOrFail('b-01'),
        )); // 2 days
        $this->assertSame('soon', $stock->batchStatus(
            InventoryBatch::findOrFail('b-05'),
        )); // 12 days
        $this->assertSame('ok', $stock->batchStatus(
            InventoryBatch::findOrFail('b-09'),
        )); // 60 days

        $expired = InventoryBatch::findOrFail('b-01');
        $expired->expiry_date = now()->subDay();
        $this->assertSame('expired', $stock->batchStatus($expired));
        $this->assertSame(-1, $stock->daysLeft($expired->expiry_date));
    }

    public function test_below_par_detection(): void
    {
        $stock = $this->stock();

        $this->assertTrue($stock->isBelowPar(Ingredient::findOrFail('m-milk'), 'br-tanta'));
        $this->assertFalse($stock->isBelowPar(Ingredient::findOrFail('m-milk'), null));
        $this->assertFalse($stock->isBelowPar(Ingredient::findOrFail('m-chicken'), 'br-tanta'));
    }

    public function test_expiring_batches_are_fefo_ordered(): void
    {
        $batches = $this->stock()->expiringBatches('br-tanta');

        $this->assertCount(9, $batches);
        $this->assertSame('b-01', $batches->first()->id);
    }
}
