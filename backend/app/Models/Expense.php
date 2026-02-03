<?php

namespace App\Models;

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
