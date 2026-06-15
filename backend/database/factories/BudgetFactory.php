<?php

namespace Database\Factories;

use App\Models\Budget;
use App\Models\ExpenseCategory;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Budget>
 */
class BudgetFactory extends Factory
{
    protected $model = Budget::class;

    public function definition(): array
    {
        return [
            'user_id' => User::factory(),
            'month' => $this->faker->dateTimeBetween('-6 months', '+6 months')->format('Y-m-01'),
            'expense_category_id' => ExpenseCategory::factory(),
            'amount' => $this->faker->numberBetween(10000, 200000),
            'alert_threshold' => 80,
        ];
    }
}
