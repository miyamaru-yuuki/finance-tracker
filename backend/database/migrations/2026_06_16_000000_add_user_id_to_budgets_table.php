<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('budgets', function (Blueprint $table) {
            $table->dropUnique('budgets_month_expense_category_id_unique');
            $table->foreignId('user_id')
                ->nullable()
                ->after('id')
                ->constrained()
                ->cascadeOnDelete();
        });

        DB::statement(<<<'SQL'
            UPDATE budgets
            SET user_id = (
                SELECT expense_categories.user_id
                FROM expense_categories
                WHERE expense_categories.id = budgets.expense_category_id
            )
            WHERE EXISTS (
                SELECT 1
                FROM expense_categories
                WHERE expense_categories.id = budgets.expense_category_id
                    AND expense_categories.user_id IS NOT NULL
            )
        SQL);

        Schema::table('budgets', function (Blueprint $table) {
            $table->unique(['user_id', 'month', 'expense_category_id']);
            $table->index(['user_id', 'month']);
        });
    }

    public function down(): void
    {
        Schema::table('budgets', function (Blueprint $table) {
            $table->dropIndex('budgets_user_id_month_index');
            $table->dropUnique('budgets_user_id_month_expense_category_id_unique');
            $table->dropConstrainedForeignId('user_id');
            $table->unique(['month', 'expense_category_id']);
        });
    }
};
