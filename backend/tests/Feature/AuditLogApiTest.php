<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AuditLogApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_list_audit_logs_with_filters(): void
    {
        $admin = User::factory()->admin()->create();
        $actor = User::factory()->create();

        AuditLog::create([
            'actor_id' => $actor->id,
            'action' => 'budget.updated',
            'target_type' => 'Budget',
            'target_id' => 10,
            'path' => 'api/budgets/10',
            'method' => 'PATCH',
            'status_code' => 200,
            'before' => ['amount' => 1000],
            'after' => ['amount' => 2000],
            'created_at' => now(),
        ]);
        AuditLog::create([
            'actor_id' => $actor->id,
            'action' => 'expense.created',
            'target_type' => 'Expense',
            'target_id' => 20,
            'created_at' => now(),
        ]);

        Sanctum::actingAs($admin);

        $this->getJson('/api/admin/audit-logs?action=budget.updated&target_type=Budget')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.action', 'budget.updated')
            ->assertJsonPath('data.0.actor.email', $actor->email)
            ->assertJsonPath('data.0.before.amount', 1000)
            ->assertJsonPath('meta.total', 1);
    }

    public function test_admin_can_filter_audit_logs_by_offset_datetime_range(): void
    {
        $admin = User::factory()->admin()->create();
        $actor = User::factory()->create();

        AuditLog::create([
            'actor_id' => $actor->id,
            'action' => 'budget.updated',
            'target_type' => 'Budget',
            'target_id' => 10,
            'created_at' => '2026-06-16 00:30:00',
        ]);
        AuditLog::create([
            'actor_id' => $actor->id,
            'action' => 'budget.updated',
            'target_type' => 'Budget',
            'target_id' => 11,
            'created_at' => '2026-06-16 02:00:00',
        ]);

        Sanctum::actingAs($admin);

        $this->getJson('/api/admin/audit-logs?from=2026-06-16T09:00:00%2B09:00&to=2026-06-16T09:59:59%2B09:00')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.target_id', 10);
    }

    public function test_non_admin_cannot_list_audit_logs(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->getJson('/api/admin/audit-logs')->assertForbidden();
    }
}
