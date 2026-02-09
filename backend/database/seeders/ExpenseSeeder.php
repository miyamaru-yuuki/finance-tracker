<?php

namespace Database\Seeders;

use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\User;
use Illuminate\Database\Seeder;

class ExpenseSeeder extends Seeder
{
    public function run(): void
    {
        // Make seeding idempotent for local dev
        if ($existing = User::where('email', 'demo@example.com')->first()) {
            $existing->expenses()->delete();
            $existing->expenseCategories()->delete();
            $existing->delete();
        }

        $user = User::factory()->create([
            'name' => 'Demo User',
            'email' => 'demo@example.com',
        ]);

        collect([
            ['name' => '家賃', 'slug' => 'rent', 'sort_order' => 5],
            ['name' => '光熱費', 'slug' => 'utilities', 'sort_order' => 8],
        ])->each(fn ($attrs) => ExpenseCategory::create(array_merge($attrs, [
            'user_id' => null,
            'is_active' => true,
        ])));

        $categories = collect([
            ['name' => '食費', 'slug' => 'food', 'sort_order' => 10],
            ['name' => '交通', 'slug' => 'transport', 'sort_order' => 20],
            ['name' => 'カフェ', 'slug' => 'coffee', 'sort_order' => 30],
        ])->map(fn ($attrs) => ExpenseCategory::create(array_merge($attrs, [
            'user_id' => $user->id,
            'is_active' => true,
        ])));

        $data = [
            ['spent_on' => now()->toDateString(), 'amount' => 1200, 'note' => 'ランチ', 'category' => '食費', 'expense_category_id' => $categories[0]->id],
            ['spent_on' => now()->subDay()->toDateString(), 'amount' => 780, 'note' => '電車代', 'category' => '交通', 'expense_category_id' => $categories[1]->id],
            ['spent_on' => now()->subDays(2)->toDateString(), 'amount' => 450, 'note' => 'コーヒー', 'category' => 'カフェ', 'expense_category_id' => $categories[2]->id],
        ];

        foreach ($data as $item) {
            Expense::create(array_merge($item, ['user_id' => $user->id]));
        }
    }
}
