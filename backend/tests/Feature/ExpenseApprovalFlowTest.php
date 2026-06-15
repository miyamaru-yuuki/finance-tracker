<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ExpenseApprovalFlowTest extends TestCase
{
    use RefreshDatabase;

    public function test_owner_can_submit_draft_expense(): void
    {
        $user = User::factory()->create();
        $category = ExpenseCategory::factory()->for($user, 'user')->create();
        $expense = Expense::factory()
            ->for($category, 'expenseCategory')
            ->for($user, 'user')
            ->create([
                'status' => Expense::STATUS_DRAFT,
                'lock_version' => 1,
            ]);

        Sanctum::actingAs($user);

        $this->postJson("/api/expenses/{$expense->id}/submit", [
            'lock_version' => 1,
        ])->assertOk()
            ->assertJsonPath('data.status', Expense::STATUS_SUBMITTED)
            ->assertJsonPath('data.lock_version', 2);

        $this->assertDatabaseHas('expenses', [
            'id' => $expense->id,
            'status' => Expense::STATUS_SUBMITTED,
            'lock_version' => 2,
        ]);

        $log = AuditLog::first();
        $this->assertSame('expense.submitted', $log->action);
        $this->assertSame(Expense::STATUS_DRAFT, $log->before['status']);
        $this->assertSame(Expense::STATUS_SUBMITTED, $log->after['status']);
    }

    public function test_admin_can_approve_submitted_expense(): void
    {
        $user = User::factory()->create();
        $admin = User::factory()->admin()->create();
        $category = ExpenseCategory::factory()->for($user, 'user')->create();
        $expense = Expense::factory()
            ->for($category, 'expenseCategory')
            ->for($user, 'user')
            ->create([
                'status' => Expense::STATUS_SUBMITTED,
                'lock_version' => 2,
            ]);

        Sanctum::actingAs($admin);

        $this->postJson("/api/expenses/{$expense->id}/approve", [
            'lock_version' => 2,
        ])->assertOk()
            ->assertJsonPath('data.status', Expense::STATUS_APPROVED)
            ->assertJsonPath('data.decided_by', $admin->id)
            ->assertJsonPath('data.lock_version', 3);

        $this->assertDatabaseHas('expenses', [
            'id' => $expense->id,
            'status' => Expense::STATUS_APPROVED,
            'decided_by' => $admin->id,
            'lock_version' => 3,
        ]);

        $log = AuditLog::first();
        $this->assertSame('expense.approved', $log->action);
        $this->assertSame($admin->id, $log->actor_id);
        $this->assertSame(Expense::STATUS_APPROVED, $log->after['status']);
    }

    public function test_admin_can_reject_submitted_expense_with_reason(): void
    {
        $user = User::factory()->create();
        $admin = User::factory()->admin()->create();
        $category = ExpenseCategory::factory()->for($user, 'user')->create();
        $expense = Expense::factory()
            ->for($category, 'expenseCategory')
            ->for($user, 'user')
            ->create([
                'status' => Expense::STATUS_SUBMITTED,
                'lock_version' => 4,
            ]);

        Sanctum::actingAs($admin);

        $this->postJson("/api/expenses/{$expense->id}/reject", [
            'lock_version' => 4,
            'rejection_reason' => '領収書が不足しています',
        ])->assertOk()
            ->assertJsonPath('data.status', Expense::STATUS_REJECTED)
            ->assertJsonPath('data.rejection_reason', '領収書が不足しています')
            ->assertJsonPath('data.decided_by', $admin->id);

        $log = AuditLog::first();
        $this->assertSame('expense.rejected', $log->action);
        $this->assertSame('領収書が不足しています', $log->after['rejection_reason']);
    }

    public function test_non_admin_cannot_approve_submitted_expense(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();
        $category = ExpenseCategory::factory()->for($user, 'user')->create();
        $expense = Expense::factory()
            ->for($category, 'expenseCategory')
            ->for($user, 'user')
            ->create([
                'status' => Expense::STATUS_SUBMITTED,
                'lock_version' => 2,
            ]);

        Sanctum::actingAs($otherUser);

        $this->postJson("/api/expenses/{$expense->id}/approve", [
            'lock_version' => 2,
        ])->assertForbidden();
    }

    public function test_approval_queue_is_admin_only_and_returns_submitted_expenses(): void
    {
        $user = User::factory()->create();
        $admin = User::factory()->admin()->create();
        $category = ExpenseCategory::factory()->for($user, 'user')->create();
        $submitted = Expense::factory()
            ->for($category, 'expenseCategory')
            ->for($user, 'user')
            ->create(['status' => Expense::STATUS_SUBMITTED]);
        Expense::factory()
            ->for($category, 'expenseCategory')
            ->for($user, 'user')
            ->create(['status' => Expense::STATUS_DRAFT]);

        Sanctum::actingAs($user);
        $this->getJson('/api/expenses/approval-queue')->assertForbidden();

        Sanctum::actingAs($admin);
        $response = $this->getJson('/api/expenses/approval-queue');

        $response->assertOk();
        $this->assertCount(1, $response->json('data'));
        $this->assertSame($submitted->id, $response->json('data.0.id'));
        $this->assertSame($user->name, $response->json('data.0.user.name'));
    }

    public function test_submitted_expense_cannot_be_edited_or_deleted_by_owner(): void
    {
        $user = User::factory()->create();
        $category = ExpenseCategory::factory()->for($user, 'user')->create();
        $expense = Expense::factory()
            ->for($category, 'expenseCategory')
            ->for($user, 'user')
            ->create([
                'status' => Expense::STATUS_SUBMITTED,
                'lock_version' => 1,
            ]);

        Sanctum::actingAs($user);

        $this->patchJson("/api/expenses/{$expense->id}", [
            'amount' => 2000,
            'lock_version' => 1,
        ])->assertForbidden();

        $this->deleteJson("/api/expenses/{$expense->id}")->assertForbidden();
    }
}
