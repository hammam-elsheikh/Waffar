<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class MenuItem extends Model
{
    use SoftDeletes;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = ['id', 'name', 'category', 'price'];

    protected function casts(): array
    {
        return ['price' => 'float'];
    }

    /**
     * API-created items get a slug id (d-...) from the name; a collision
     * gets a numeric suffix. Seeded items carry their mock ids.
     */
    protected static function booted(): void
    {
        static::creating(function (MenuItem $item): void {
            if ($item->id !== null && $item->id !== '') {
                return;
            }

            $base = 'd-'.\Illuminate\Support\Str::slug($item->name, '-');
            $candidate = $base;
            $suffix = 2;

            while (static::withTrashed()->whereKey($candidate)->exists()) {
                $candidate = $base.'-'.$suffix;
                $suffix++;
            }

            $item->id = $candidate;
        });
    }

    public function recipes(): HasMany
    {
        return $this->hasMany(Recipe::class)->orderByDesc('version');
    }

    public function activeRecipe(): ?Recipe
    {
        return $this->recipes()->where('is_active', true)->first();
    }

    public function sales(): HasMany
    {
        return $this->hasMany(SalesRecord::class);
    }
}
