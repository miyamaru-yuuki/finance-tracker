<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Budget extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'household_id',
        'month',
        'expense_category_id',
        'amount',
        'alert_threshold',
    ];

    protected $casts = [
        'amount' => 'integer',
        'alert_threshold' => 'integer',
    ];

    public function expenseCategory()
    {
        return $this->belongsTo(ExpenseCategory::class, 'expense_category_id');
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function household()
    {
        return $this->belongsTo(Household::class);
    }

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
}
