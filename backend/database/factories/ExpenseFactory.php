<?php

namespace Database\Factories;

use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Expense>
 */
class ExpenseFactory extends Factory
{
    protected $model = Expense::class;

    public function definition(): array
    {
        $user = User::factory();

        return [
            'user_id' => $user,
            'expense_category_id' => ExpenseCategory::factory()->for($user, 'user'),
            'spent_on' => $this->faker->date(),
            'amount' => $this->faker->numberBetween(100, 10000),
            'category' => $this->faker->randomElement(['food', 'transport', 'other']),
            'note' => $this->faker->optional()->sentence(5),
            'lock_version' => 1,
            'status' => Expense::STATUS_DRAFT,
        ];
    }

    public function configure(): static
    {
        return $this->afterCreating(function (Expense $expense): void {
            if ($expense->expenseCategory && $expense->category !== $expense->expenseCategory->name) {
                $expense->updateQuietly(['category' => $expense->expenseCategory->name]);
            }
        });
    }
}
