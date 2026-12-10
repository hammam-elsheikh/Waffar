<?php

namespace App\Models;

use App\Enums\NotificationType;
use App\Enums\UserRole;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Notification extends Model
{
    protected $fillable = ['branch_id', 'type', 'title', 'body', 'link', 'audience', 'read_at'];

    protected function casts(): array
    {
        return [
            'type' => NotificationType::class,
            'audience' => 'array',
            'read_at' => 'datetime',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function isRead(): bool
    {
        return $this->read_at !== null;
    }

    /** Whether a role may see this notification (role-aware listing). */
    public function visibleTo(UserRole $role): bool
    {
        return in_array($role->value, $this->audience ?? [], true);
    }

    /** Notifications visible to a user, newest first. */
    public static function scopeVisibleTo($query, UserRole $role)
    {
        return $query->whereJsonContains('audience', $role->value);
    }
}
