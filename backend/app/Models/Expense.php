<?php

namespace App\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Expense extends Model
{
    use HasFactory;

    public const STATUS_DRAFT = 'draft';
    public const STATUS_SUBMITTED = 'submitted';
    public const STATUS_APPROVED = 'approved';
    public const STATUS_REJECTED = 'rejected';

    protected $fillable = [
        'user_id',
        'household_id',
        'expense_category_id',
        'spent_on',
        'amount',
        'category',
        'note',
        'idempotency_key',
        'lock_version',
        'status',
        'submitted_at',
        'decided_at',
        'decided_by',
        'rejection_reason',
    ];

    protected $casts = [
        'spent_on' => 'date',
        'submitted_at' => 'datetime',
        'decided_at' => 'datetime',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function expenseCategory()
    {
        return $this->belongsTo(ExpenseCategory::class, 'expense_category_id');
    }

    public function household()
    {
        return $this->belongsTo(Household::class);
    }

    public function decidedBy()
    {
        return $this->belongsTo(User::class, 'decided_by');
    }

    /* -----------------------------------------------------------------
     |  Query scopes
     | -----------------------------------------------------------------
     */

    public function scopeOwnedBy($query, User $user)
    {
        return $query->where('user_id', $user->id);
    }

    public function scopeVisibleTo($query, User $user)
    {
        $householdId = $user->activeHouseholdId();

        if ($householdId !== null) {
            return $query->where('household_id', $householdId);
        }

        return $query->where('user_id', $user->id)
            ->whereNull('household_id');
    }

    public function scopeFilter($query, array $filters)
    {
        if (! empty($filters['category_id'])) {
            $query->where('expense_category_id', $filters['category_id']);
        }

        if (! empty($filters['from'])) {
            $query->whereDate('spent_on', '>=', $filters['from']);
        }

        if (! empty($filters['to'])) {
            $query->whereDate('spent_on', '<=', $filters['to']);
        }

        if (! empty($filters['min_amount'])) {
            $query->where('amount', '>=', $filters['min_amount']);
        }

        if (! empty($filters['max_amount'])) {
            $query->where('amount', '<=', $filters['max_amount']);
        }

        if (! empty($filters['q'])) {
            $query->where(function ($q) use ($filters): void {
                $q->where('note', 'like', '%'.$filters['q'].'%')
                    ->orWhere('category', 'like', '%'.$filters['q'].'%');
            });
        }

        if (! empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        return $query;
    }

    public function scopeSort($query, string $sort, string $order)
    {
        $column = match ($sort) {
            'amount' => 'amount',
            'created_at' => 'created_at',
            default => 'spent_on',
        };

        return $query->orderBy($column, $order);
    }

    public function getSpentAtAttribute(): mixed
    {
        return $this->spent_on;
    }

    public function setSpentAtAttribute($value): void
    {
        $this->attributes['spent_on'] = $value;
    }

    public function getMemoAttribute(): mixed
    {
        return $this->note;
    }

    public function setMemoAttribute($value): void
    {
        $this->attributes['note'] = $value;
    }

    public function canBeEditedBy(User $user): bool
    {
        if (! in_array($this->status, [self::STATUS_DRAFT, self::STATUS_REJECTED], true)) {
            return false;
        }

        if ($this->household_id === null) {
            return $this->user_id === $user->id;
        }

        if ($this->user_id === $user->id) {
            return true;
        }

        return HouseholdMember::query()
            ->where('household_id', $this->household_id)
            ->where('user_id', $user->id)
            ->where('role', Household::ROLE_ADMIN)
            ->exists();
    }

    public function canBeSubmittedBy(User $user): bool
    {
        return $this->user_id === $user->id
            && in_array($this->status, [self::STATUS_DRAFT, self::STATUS_REJECTED], true);
    }

    public function canBeApprovedBy(User $user): bool
    {
        return $user->isAdmin() && $this->status === self::STATUS_SUBMITTED;
    }

    public function canBeRejectedBy(User $user): bool
    {
        return $user->isAdmin() && $this->status === self::STATUS_SUBMITTED;
    }
}
