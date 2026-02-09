<?php

namespace App\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Expense extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'expense_category_id',
        'spent_on',
        'amount',
        'category',
        'note',
        'idempotency_key',
        'lock_version',
    ];

    protected $casts = [
        'spent_on' => 'date',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function expenseCategory()
    {
        return $this->belongsTo(ExpenseCategory::class, 'expense_category_id');
    }

    /* -----------------------------------------------------------------
     |  Query scopes
     | -----------------------------------------------------------------
     */

    public function scopeOwnedBy($query, User $user)
    {
        return $query->where('user_id', $user->id);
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
}
