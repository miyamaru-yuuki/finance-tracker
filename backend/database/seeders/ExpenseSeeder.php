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
        $users = collect([
            ['name' => 'デモユーザー', 'email' => 'demo@example.com', 'is_admin' => true],
            ['name' => '健太', 'email' => 'kenta@example.com', 'is_admin' => false],
            ['name' => '美咲', 'email' => 'misaki@example.com', 'is_admin' => false],
            ['name' => '翔太', 'email' => 'shota@example.com', 'is_admin' => false],
            ['name' => '結衣', 'email' => 'yui@example.com', 'is_admin' => false],
            ['name' => '大輝', 'email' => 'daiki@example.com', 'is_admin' => false],
            ['name' => '彩花', 'email' => 'ayaka@example.com', 'is_admin' => false],
            ['name' => '蓮', 'email' => 'ren@example.com', 'is_admin' => false],
            ['name' => '陽菜', 'email' => 'hina@example.com', 'is_admin' => false],
            ['name' => '悠斗', 'email' => 'yuto@example.com', 'is_admin' => false],
        ])->map(function (array $user) {
            $model = User::firstOrNew(['email' => $user['email']]);
            $model->forceFill([
                'name' => $user['name'],
                'password' => 'password',
                'email_verified_at' => now(),
                'is_admin' => $user['is_admin'],
            ])->save();

            return $model;
        });

        User::whereNotIn('email', $users->pluck('email'))->update(['is_admin' => false]);

        $user = $users->firstWhere('email', 'demo@example.com');

        collect([
            ['name' => '家賃', 'slug' => 'rent', 'sort_order' => 5],
            ['name' => '光熱費', 'slug' => 'utilities', 'sort_order' => 8],
        ])->each(fn ($attrs) => ExpenseCategory::updateOrCreate(
            ['user_id' => null, 'slug' => $attrs['slug']],
            array_merge($attrs, ['is_active' => true]),
        ));

        $categories = collect([
            ['name' => '食費', 'slug' => 'food', 'sort_order' => 10],
            ['name' => '交通', 'slug' => 'transport', 'sort_order' => 20],
            ['name' => 'カフェ', 'slug' => 'coffee', 'sort_order' => 30],
        ])->map(fn ($attrs) => ExpenseCategory::updateOrCreate(
            ['user_id' => $user->id, 'slug' => $attrs['slug']],
            array_merge($attrs, ['is_active' => true]),
        ));

        $user->expenses()->delete();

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
