<?php

namespace App\Policies;

use App\Models\Expense;
use App\Models\User;
use Illuminate\Auth\Access\HandlesAuthorization;

class ExpensePolicy
{
    use HandlesAuthorization;

    public function view(User $user, Expense $expense): bool
    {
        if ($expense->household_id === null) {
            return $expense->user_id === $user->id;
        }

        return $user->householdMemberships()
            ->where('household_id', $expense->household_id)
            ->exists();
    }

    public function update(User $user, Expense $expense): bool
    {
        return $expense->canBeEditedBy($user);
    }

    public function delete(User $user, Expense $expense): bool
    {
        return $expense->canBeEditedBy($user);
    }

    public function submit(User $user, Expense $expense): bool
    {
        return $expense->canBeSubmittedBy($user);
    }

    public function approve(User $user, Expense $expense): bool
    {
        return $expense->canBeApprovedBy($user);
    }

    public function reject(User $user, Expense $expense): bool
    {
        return $expense->canBeRejectedBy($user);
    }
}
