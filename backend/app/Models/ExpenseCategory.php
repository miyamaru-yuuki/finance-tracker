<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ExpenseCategory extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'name',
        'slug',
        'sort_order',
        'is_active',
    ];

    protected $casts = [
        'is_active' => 'boolean',
        'sort_order' => 'integer',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function expenses()
    {
        return $this->hasMany(Expense::class);
    }

    public function budgets()
    {
        return $this->hasMany(Budget::class);
    }

    public function isFixed(): bool
    {
        return $this->user_id === null;
    }

    public function scopeVisibleTo($query, User $user)
    {
        return $query->where(function ($q) use ($user): void {
            $q->where('user_id', $user->id)
                ->orWhereNull('user_id');
        });
    }

    public function scopeAccessibleBy($query, User $user)
    {
        return $query->visibleTo($user);
    }

    public function scopeEditableBy($query, User $user)
    {
        return $query->where(function ($q) use ($user): void {
            $q->where('user_id', $user->id);

            if ($user->isAdmin()) {
                $q->orWhereNull('user_id');
            }
        });
    }
}
