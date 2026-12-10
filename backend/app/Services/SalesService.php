<?php

namespace App\Services;

use App\Models\MenuItem;
use App\Models\SalesRecord;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Sales entry. A sale snapshots the menu item's price and the dish cost
 * of the active recipe at sale time. Sales do NOT deduct stock (Phase 4
 * boundary): the variance report compares theoretical consumption
 * (sales x recipes) against actual stock.
 *
 * CSV import is native PHP (str_getcsv) — no new dependency. A duplicate
 * is the same branch + menu item + day + quantity as an existing record
 * (or as an earlier row in the same file).
 */
class SalesService
{
    public const CSV_HEADERS = ['menu_item_id', 'qty', 'sold_on'];

    public function __construct(private readonly RecipeService $recipes) {}

    /**
     * Record one manual sale. The dish cost comes from the active recipe;
     * a menu item with no active recipe cannot be sold (422).
     */
    public function recordSale(array $data, User $user): SalesRecord
    {
        $item = MenuItem::findOrFail($data['menu_item_id']);

        if (SalesRecord::existsDuplicate($data['branch_id'], $item->id, $data['sold_on'], (float) $data['qty'])) {
            throw ValidationException::withMessages([
                'qty' => 'البيع ده متسجّل قبل كده (نفس الفرع والطبق واليوم والكمية).',
            ]);
        }

        $recipe = $this->recipes->activeRecipe($item);
        $unitCost = $this->recipes->dishUnitCost($item, $data['branch_id']);

        return DB::transaction(function () use ($data, $item, $recipe, $unitCost, $user) {
            $qty = (float) $data['qty'];

            return SalesRecord::create([
                'branch_id' => $data['branch_id'],
                'menu_item_id' => $item->id,
                'recipe_id' => $recipe->id,
                'qty' => $qty,
                'unit_price' => (float) $item->price,
                'unit_cost' => $unitCost,
                'total_price' => round($qty * (float) $item->price, 2),
                'total_cost' => round($qty * $unitCost, 2),
                'sold_on' => $data['sold_on'],
                'recorded_by' => $user->id,
            ]);
        });
    }

    /**
     * Parse CSV text into rows. Header must be exactly
     * `menu_item_id,qty,sold_on`. Returns parsed rows with their line
     * number plus rows that failed to parse at all.
     *
     * @return array{rows: array<int, array{line: int, menu_item_id: string|null, qty: float|null, sold_on: string|null}>, parse_errors: array<int, array{line: int, errors: string[]}>}
     */
    public function parseCsv(string $csv): array
    {
        $lines = preg_split('/\r\n|\r|\n/', trim($csv));
        $rows = [];
        $parseErrors = [];

        if ($lines === false || $lines === ['']) {
            return ['rows' => [], 'parse_errors' => [['line' => 0, 'errors' => ['الملف فاضي.']]]];
        }

        $header = array_map('trim', str_getcsv(array_shift($lines)));

        if ($header !== self::CSV_HEADERS) {
            return [
                'rows' => [],
                'parse_errors' => [[
                    'line' => 1,
                    'errors' => ['أول سطر لازم يكون: '.implode(',', self::CSV_HEADERS)],
                ]],
            ];
        }

        foreach ($lines as $index => $line) {
            if (trim($line) === '') {
                continue;
            }

            $lineNo = $index + 2;
            $fields = array_map('trim', str_getcsv($line));

            if (count($fields) !== 3) {
                $parseErrors[] = ['line' => $lineNo, 'errors' => ['السطر لازم يكون فيه 3 أعمدة.']];

                continue;
            }

            [$menuItemId, $qty, $soldOn] = $fields;

            $rows[] = [
                'line' => $lineNo,
                'menu_item_id' => $menuItemId !== '' ? $menuItemId : null,
                'qty' => is_numeric($qty) ? (float) $qty : null,
                'sold_on' => $soldOn !== '' ? $soldOn : null,
            ];
        }

        return ['rows' => $rows, 'parse_errors' => $parseErrors];
    }

    /**
     * Validate parsed rows against the database. Returns the split the
     * frontend preview shows: valid / invalid (with reasons) / duplicates.
     *
     * @return array{valid: array<int, array<string, mixed>>, invalid: array<int, array{line: int, errors: string[]}>, duplicates: array<int, array<string, mixed>>}
     */
    public function previewImport(string $csv, string $branchId): array
    {
        $parsed = $this->parseCsv($csv);
        $valid = [];
        $invalid = $parsed['parse_errors'];
        $duplicates = [];
        $seenInFile = [];

        foreach ($parsed['rows'] as $row) {
            $errors = $this->validateRow($row);

            if ($errors !== []) {
                $invalid[] = ['line' => $row['line'], 'errors' => $errors];

                continue;
            }

            $key = implode('|', [$branchId, $row['menu_item_id'], $row['sold_on'], (string) $row['qty']]);

            if (isset($seenInFile[$key]) || SalesRecord::existsDuplicate($branchId, $row['menu_item_id'], $row['sold_on'], $row['qty'])) {
                $duplicates[] = $row;

                continue;
            }

            $seenInFile[$key] = true;
            $valid[] = $row;
        }

        return ['valid' => $valid, 'invalid' => $invalid, 'duplicates' => $duplicates];
    }

    /**
     * Commit an import: store every valid, non-duplicate row; skip
     * duplicates and invalid rows and report what happened.
     *
     * @return array{imported: int, skipped_duplicates: int, invalid: int, imported_ids: array<int, int>}
     */
    public function commitImport(string $csv, string $branchId, User $user): array
    {
        $preview = $this->previewImport($csv, $branchId);
        $importedIds = [];

        DB::transaction(function () use ($preview, $branchId, $user, &$importedIds): void {
            foreach ($preview['valid'] as $row) {
                // Re-check inside the transaction: a row may have become a
                // duplicate since the preview (concurrent import). A row
                // that fails here is skipped, not allowed to fail the
                // whole batch.
                if (SalesRecord::existsDuplicate($branchId, $row['menu_item_id'], $row['sold_on'], $row['qty'])) {
                    continue;
                }

                try {
                    $record = $this->recordSale([
                        'branch_id' => $branchId,
                        'menu_item_id' => $row['menu_item_id'],
                        'qty' => $row['qty'],
                        'sold_on' => $row['sold_on'],
                    ], $user);
                } catch (ValidationException) {
                    continue;
                }

                $importedIds[] = $record->id;
            }
        });

        return [
            'imported' => count($importedIds),
            'skipped_duplicates' => count($preview['duplicates']),
            'invalid' => count($preview['invalid']),
            'imported_ids' => $importedIds,
        ];
    }

    /** @return string[] */
    private function validateRow(array $row): array
    {
        $errors = [];

        if ($row['menu_item_id'] === null) {
            $errors[] = 'معرّف الطبق فاضي.';
        } elseif (! MenuItem::whereKey($row['menu_item_id'])->exists()) {
            $errors[] = "الطبق «{$row['menu_item_id']}» مش موجود.";
        }

        if ($row['qty'] === null || $row['qty'] <= 0) {
            $errors[] = 'الكمية لازم تكون رقم أكبر من صفر.';
        }

        if ($row['sold_on'] === null) {
            $errors[] = 'التاريخ فاضي.';
        } else {
            try {
                $date = Carbon::createFromFormat('Y-m-d', $row['sold_on']);

                if ($date->format('Y-m-d') !== $row['sold_on']) {
                    throw new \InvalidArgumentException('Out of range date.');
                }
            } catch (\Throwable) {
                $errors[] = "التاريخ «{$row['sold_on']}» مش بالصيغة YYYY-MM-DD.";
            }
        }

        return $errors;
    }
}
