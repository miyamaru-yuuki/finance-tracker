<?php

namespace Database\Factories;

use App\Models\Household;
use App\Models\HouseholdInvitation;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<HouseholdInvitation>
 */
class HouseholdInvitationFactory extends Factory
{
    protected $model = HouseholdInvitation::class;

    public function definition(): array
    {
        return [
            'household_id' => Household::factory(),
            'invited_email' => $this->faker->safeEmail(),
            'invited_by' => User::factory(),
            'token' => Str::random(64),
            'expires_at' => now()->addDays(7),
            'accepted_at' => null,
        ];
    }

    public function expired(): static
    {
        return $this->state(fn () => ['expires_at' => now()->subMinute()]);
    }
}
