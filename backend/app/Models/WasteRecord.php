<?php

namespace App\Models;

use App\Enums\WasteStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Collection;

class WasteRecord extends Model
{
    use SoftDeletes;

    /** Waste records use stable string ids ('w-01', ...) matching the frontend mock. */
    public $incrementing = false;

    protected $keyType = 'string';

    /**
     * Gross waste at or below this value (EGP) is auto-approved at log
     * time; anything above it waits for a manager/owner review (spec §10).
     */
    public const AUTO_APPROVE_LIMIT = 500.00;

    protected $fillable = [
        'id', 'branch_id', 'ingredient_id', 'menu_item_id', 'dish_qty', 'group_id',
        'reason_id', 'qty', 'unit_cost',
        'gross_value', 'status', 'recorded_by', 'reviewed_by', 'reviewed_at',
        'review_notes', 'deducted_at', 'notes',
    ];

    protected function casts(): array
    {
        return [
            'qty' => 'float',
            'dish_qty' => 'float',
            'unit_cost' => 'float',
            'gross_value' => 'float',
            'status' => WasteStatus::class,
            'reviewed_at' => 'datetime',
            'deducted_at' => 'datetime',
        ];
    }

    /**
     * Gross value above the limit needs a manager/owner review. Pure rule.
     * The limit comes from the admin settings store (SettingService) with
     * this constant as the default — callers pass the effective limit in.
     */
    public function requiresReview(?float $limit = null): bool
    {
        return $this->gross_value > ($limit ?? self::AUTO_APPROVE_LIMIT);
    }

    /** Next waste id in the w-## sequence (max + 1, counting trashed rows so a deleted record's id is never reused). */
    public static function nextId(): string
    {
        $max = self::withTrashed()
            ->where('id', 'like', 'w-%')
            ->get()
            ->map(fn (self $record) => (int) ltrim(substr($record->id, 2), '0'))
            ->max();

        return 'w-'.str_pad((string) (($max ?? 0) + 1), 2, '0', STR_PAD_LEFT);
    }

    public function canBeReviewed(): bool
    {
        return $this->status->canBeReviewed();
    }

    /** A dish waste record: one line of a wasted dish (see groupRecords). */
    public function isDishWaste(): bool
    {
        return $this->group_id !== null;
    }

    /**
     * All records of this dish-waste group (itself included). A material
     * waste record is its own group of one, so callers can treat every
     * record uniformly when approving/rejecting.
     *
     * @return Collection<int, self>
     */
    public function groupRecords()
    {
        if ($this->group_id === null) {
            return collect([$this]);
        }

        return self::query()->where('group_id', $this->group_id)->orderBy('id')->get();
    }

    public function menuItem(): BelongsTo
    {
        return $this->belongsTo(MenuItem::class);
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function ingredient(): BelongsTo
    {
        return $this->belongsTo(Ingredient::class);
    }

    public function reason(): BelongsTo
    {
        return $this->belongsTo(WasteReason::class, 'reason_id');
    }

    public function recordedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }

    public function reviewedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }
}
