<?php

namespace App\Policies;

use App\Models\ExpenseCategory;
use App\Models\User;
use Illuminate\Auth\Access\HandlesAuthorization;

class ExpenseCategoryPolicy
{
    use HandlesAuthorization;

    public function view(User $user, ExpenseCategory $category): bool
    {
        return $category->user_id === null || $category->user_id === $user->id;
    }

    public function update(User $user, ExpenseCategory $category): bool
    {
        if ($category->user_id === null) {
            return $user->isAdmin();
        }

        return $category->user_id === $user->id;
    }

    public function delete(User $user, ExpenseCategory $category): bool
    {
        if ($category->user_id === null) {
            return $user->isAdmin();
        }

        return $category->user_id === $user->id;
    }

    public function createFixed(User $user): bool
    {
        return $user->isAdmin();
    }
}
