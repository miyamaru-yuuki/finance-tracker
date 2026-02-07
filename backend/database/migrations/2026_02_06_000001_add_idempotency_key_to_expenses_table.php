<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('expenses', function (Blueprint $table) {
            $table->string('idempotency_key', 64)
                ->nullable()
                ->after('expense_category_id');

            $table->unique(
                ['user_id', 'idempotency_key'],
                'expenses_user_id_idempotency_key_unique'
            );
        });
    }

    public function down(): void
    {
        Schema::table('expenses', function (Blueprint $table) {
            $table->dropUnique('expenses_user_id_idempotency_key_unique');
            $table->dropColumn('idempotency_key');
        });
    }
};
