<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('budgets', function (Blueprint $table) {
            $table->id();
            $table->date('month');
            $table->foreignId('expense_category_id')
                ->constrained('expense_categories')
                ->restrictOnDelete();
            $table->integer('amount');
            $table->unsignedTinyInteger('alert_threshold')->default(80);
            $table->timestamps();

            $table->unique(['month', 'expense_category_id']);
            $table->index('month');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('budgets');
    }
};
