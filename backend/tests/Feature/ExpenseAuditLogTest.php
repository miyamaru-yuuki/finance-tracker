<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ExpenseAuditLogTest extends TestCase
{
    use RefreshDatabase;

    private User $user;
    private ExpenseCategory $category;

    protected function setUp(): void
    {
        parent::setUp();

        $this->user = User::factory()->create();
        $this->category = ExpenseCategory::factory()->for($this->user, 'user')->create();
    }

    private function authenticate(): void
    {
        Sanctum::actingAs($this->user);
    }

    public function test_audit_log_created_on_update(): void
    {
        $this->authenticate();

        $expense = Expense::factory()
            ->for($this->category, 'expenseCategory')
            ->for($this->user, 'user')
            ->create(['amount' => 500]);

        $this->patchJson(
            "/api/expenses/{$expense->id}",
            [
                'lock_version' => $expense->lock_version,
                'amount' => 999,
            ],
            ['X-Request-Id' => 'req-123']
        )->assertOk();

        $log = AuditLog::first();

        $this->assertNotNull($log);
        $this->assertSame($this->user->id, $log->actor_id);
        $this->assertSame('expense.updated', $log->action);
        $this->assertSame('Expense', $log->target_type);
        $this->assertSame($expense->id, $log->target_id);
        $this->assertSame('req-123', $log->request_id);
        $this->assertSame(500, $log->before['amount']);
        $this->assertSame(999, $log->after['amount']);
    }

    public function test_audit_log_created_on_delete(): void
    {
        $this->authenticate();

        $expense = Expense::factory()
            ->for($this->category, 'expenseCategory')
            ->for($this->user, 'user')
            ->create(['amount' => 700]);

        $this->deleteJson("/api/expenses/{$expense->id}")->assertNoContent();

        $log = AuditLog::first();

        $this->assertNotNull($log);
        $this->assertSame('expense.deleted', $log->action);
        $this->assertSame(700, $log->before['amount']);
        $this->assertNull($log->after);
    }

    public function test_no_audit_log_on_not_found(): void
    {
        $this->authenticate();

        $foreignExpense = Expense::factory()->create();

        $this->patchJson("/api/expenses/{$foreignExpense->id}", [
            'lock_version' => $foreignExpense->lock_version,
            'amount' => 2000,
        ])->assertNotFound();

        $this->assertDatabaseCount('audit_logs', 0);
    }
}
