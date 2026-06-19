<?php

namespace App\Policies;

use App\Models\Household;
use App\Models\User;
use Illuminate\Auth\Access\HandlesAuthorization;

class HouseholdPolicy
{
    use HandlesAuthorization;

    public function view(User $user, Household $household): bool
    {
        return $household->isMember($user);
    }

    public function update(User $user, Household $household): bool
    {
        return $household->isAdmin($user);
    }

    public function delete(User $user, Household $household): bool
    {
        return $household->isAdmin($user);
    }

    public function invite(User $user, Household $household): bool
    {
        return $household->isAdmin($user);
    }

    public function viewMembers(User $user, Household $household): bool
    {
        return $household->isAdmin($user);
    }

    public function removeMember(User $user, Household $household): bool
    {
        return $household->isAdmin($user);
    }

    public function viewReports(User $user, Household $household): bool
    {
        return $household->isMember($user);
    }

    public function viewExpenses(User $user, Household $household): bool
    {
        return $household->isMember($user);
    }
}
