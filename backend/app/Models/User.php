<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    /** @use HasFactory<\Database\Factories\UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'name',
        'email',
        'password',
    ];

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var list<string>
     */
    protected $hidden = [
        'password',
        'remember_token',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'is_admin' => 'boolean',
            'password' => 'hashed',
        ];
    }

    public function expenseCategories()
    {
        return $this->hasMany(ExpenseCategory::class);
    }

    public function expenses()
    {
        return $this->hasMany(Expense::class);
    }

    public function householdMemberships()
    {
        return $this->hasMany(HouseholdMember::class);
    }

    public function households()
    {
        return $this->belongsToMany(Household::class, 'household_members')
            ->withPivot(['role', 'joined_at'])
            ->withTimestamps();
    }

    public function householdIds()
    {
        return $this->householdMemberships()
            ->whereHas('household')
            ->pluck('household_id');
    }

    public function activeHouseholdId(): ?int
    {
        return $this->householdMemberships()
            ->whereHas('household')
            ->orderBy('joined_at')
            ->orderBy('id')
            ->value('household_id');
    }

    public function isAdmin(): bool
    {
        return (bool) $this->is_admin;
    }
}
