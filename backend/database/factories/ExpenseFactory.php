<?php

namespace Database\Factories;

use App\Models\Expense;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Expense>
 */
class ExpenseFactory extends Factory
{
    protected $model = Expense::class;

    public function definition(): array
    {
        return [
            'spent_on' => $this->faker->date(),
            'amount' => $this->faker->numberBetween(100, 10000),
            'category' => $this->faker->randomElement(['food', 'transport', 'other']),
            'note' => $this->faker->optional()->sentence(5),
        ];
    }
}
