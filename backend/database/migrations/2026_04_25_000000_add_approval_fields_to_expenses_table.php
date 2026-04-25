<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('expenses', function (Blueprint $table) {
            $table->string('status', 20)->default('draft')->after('lock_version');
            $table->timestamp('submitted_at')->nullable()->after('status');
            $table->timestamp('decided_at')->nullable()->after('submitted_at');
            $table->foreignId('decided_by')
                ->nullable()
                ->after('decided_at')
                ->constrained('users')
                ->nullOnDelete();
            $table->string('rejection_reason', 255)->nullable()->after('decided_by');
        });
    }

    public function down(): void
    {
        Schema::table('expenses', function (Blueprint $table) {
            $table->dropConstrainedForeignId('decided_by');
            $table->dropColumn([
                'status',
                'submitted_at',
                'decided_at',
                'rejection_reason',
            ]);
        });
    }
};
