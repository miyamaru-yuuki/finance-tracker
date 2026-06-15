<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('audit_logs', function (Blueprint $table): void {
            $table->string('path')->nullable()->after('request_id');
            $table->string('method', 10)->nullable()->after('path');
            $table->unsignedSmallInteger('status_code')->nullable()->after('method');
            $table->json('metadata')->nullable()->after('after');

            $table->index(['action', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::table('audit_logs', function (Blueprint $table): void {
            $table->dropIndex(['action', 'created_at']);
            $table->dropColumn(['path', 'method', 'status_code', 'metadata']);
        });
    }
};
