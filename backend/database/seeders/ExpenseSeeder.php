<?php

namespace Database\Seeders;

use App\Models\Expense;
use Illuminate\Database\Seeder;

class ExpenseSeeder extends Seeder
{
    public function run(): void
    {
        $data = [
            ['spent_on' => now()->toDateString(), 'amount' => 1200, 'category' => 'food', 'note' => 'ランチ'],
            ['spent_on' => now()->subDay()->toDateString(), 'amount' => 780, 'category' => 'transport', 'note' => '電車代'],
            ['spent_on' => now()->subDays(2)->toDateString(), 'amount' => 450, 'category' => 'coffee', 'note' => 'コーヒー'],
        ];

        foreach ($data as $item) {
            Expense::create($item);
        }
    }
}
