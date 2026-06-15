<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Budget;
use App\Models\ExpenseCategory;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class BudgetApiTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private ExpenseCategory $category;

    protected function setUp(): void
    {
        parent::setUp();

        $this->user = User::factory()->create();
        $this->category = ExpenseCategory::factory()->for($this->user, 'user')->create([
            'name' => 'Food',
            'slug' => 'food',
        ]);

        Sanctum::actingAs($this->user);
    }

    private function payload(array $overrides = []): array
    {
        return array_merge([
            'month' => '2026-06',
            'expense_category_id' => $this->category->id,
            'amount' => 50000,
        ], $overrides);
    }

    public function test_can_list_budgets(): void
    {
        Budget::factory()->for($this->user, 'user')->for($this->category, 'expenseCategory')->create([
            'month' => '2026-06-01',
            'amount' => 50000,
        ]);
        Budget::factory()->for($this->user, 'user')->for($this->category, 'expenseCategory')->create([
            'month' => '2026-05-01',
            'amount' => 40000,
        ]);

        $response = $this->getJson('/api/budgets');

        $response->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.month', '2026-06')
            ->assertJsonPath('data.0.category.id', $this->category->id);
    }

    public function test_list_only_returns_current_user_budgets(): void
    {
        $otherUser = User::factory()->create();
        $otherCategory = ExpenseCategory::factory()->for($otherUser, 'user')->create();

        Budget::factory()->for($this->user, 'user')->for($this->category, 'expenseCategory')->create([
            'month' => '2026-06-01',
        ]);
        Budget::factory()->for($otherUser, 'user')->for($otherCategory, 'expenseCategory')->create([
            'month' => '2026-06-01',
        ]);

        $this->getJson('/api/budgets')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.expense_category_id', $this->category->id);
    }

    public function test_can_create_budget(): void
    {
        $response = $this->postJson('/api/budgets', $this->payload());

        $response->assertCreated()
            ->assertJsonPath('data.month', '2026-06')
            ->assertJsonPath('data.expense_category_id', $this->category->id)
            ->assertJsonPath('data.amount', 50000)
            ->assertJsonPath('data.alert_threshold', 80);

        $this->assertDatabaseHas('budgets', [
            'user_id' => $this->user->id,
            'month' => '2026-06-01',
            'expense_category_id' => $this->category->id,
            'amount' => 50000,
            'alert_threshold' => 80,
        ]);

        $log = AuditLog::first();
        $this->assertSame('budget.created', $log->action);
        $this->assertSame(50000, $log->after['amount']);
    }

    public function test_cannot_create_duplicate_month_and_category_budget(): void
    {
        Budget::factory()->for($this->user, 'user')->for($this->category, 'expenseCategory')->create([
            'month' => '2026-06-01',
        ]);

        $this->postJson('/api/budgets', $this->payload())
            ->assertStatus(422)
            ->assertJsonValidationErrors(['expense_category_id']);
    }

    public function test_can_create_same_month_and_category_budget_for_different_users(): void
    {
        $otherUser = User::factory()->create();

        Budget::factory()->for($otherUser, 'user')->for($this->category, 'expenseCategory')->create([
            'month' => '2026-06-01',
        ]);

        $this->postJson('/api/budgets', $this->payload())
            ->assertCreated()
            ->assertJsonPath('data.expense_category_id', $this->category->id);

        $this->assertDatabaseHas('budgets', [
            'user_id' => $this->user->id,
            'month' => '2026-06-01',
            'expense_category_id' => $this->category->id,
        ]);
    }

    public function test_cannot_create_budget_for_another_users_category(): void
    {
        $otherUser = User::factory()->create();
        $otherCategory = ExpenseCategory::factory()->for($otherUser, 'user')->create();

        $this->postJson('/api/budgets', $this->payload([
            'expense_category_id' => $otherCategory->id,
        ]))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['expense_category_id']);
    }

    public function test_can_update_budget(): void
    {
        $budget = Budget::factory()->for($this->user, 'user')->for($this->category, 'expenseCategory')->create([
            'month' => '2026-06-01',
            'amount' => 50000,
        ]);

        $response = $this->patchJson("/api/budgets/{$budget->id}", [
            'month' => '2026-07',
            'amount' => 60000,
            'alert_threshold' => 90,
        ]);

        $response->assertOk()
            ->assertJsonPath('data.month', '2026-07')
            ->assertJsonPath('data.amount', 60000)
            ->assertJsonPath('data.alert_threshold', 90);

        $this->assertDatabaseHas('budgets', [
            'id' => $budget->id,
            'month' => '2026-07-01',
            'amount' => 60000,
            'alert_threshold' => 90,
        ]);

        $log = AuditLog::first();
        $this->assertSame('budget.updated', $log->action);
        $this->assertSame(50000, $log->before['amount']);
        $this->assertSame(60000, $log->after['amount']);
    }

    public function test_cannot_update_budget_to_duplicate_month_and_category(): void
    {
        $budget = Budget::factory()->for($this->user, 'user')->for($this->category, 'expenseCategory')->create([
            'month' => '2026-06-01',
        ]);
        Budget::factory()->for($this->user, 'user')->for($this->category, 'expenseCategory')->create([
            'month' => '2026-07-01',
        ]);

        $this->patchJson("/api/budgets/{$budget->id}", [
            'month' => '2026-07',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['expense_category_id']);
    }

    public function test_cannot_show_update_or_delete_another_users_budget(): void
    {
        $otherUser = User::factory()->create();
        $otherCategory = ExpenseCategory::factory()->for($otherUser, 'user')->create();
        $budget = Budget::factory()->for($otherUser, 'user')->for($otherCategory, 'expenseCategory')->create();

        $this->getJson("/api/budgets/{$budget->id}")->assertNotFound();
        $this->patchJson("/api/budgets/{$budget->id}", ['amount' => 60000])->assertNotFound();
        $this->deleteJson("/api/budgets/{$budget->id}")->assertNotFound();
    }

    public function test_can_delete_budget(): void
    {
        $budget = Budget::factory()->for($this->user, 'user')->for($this->category, 'expenseCategory')->create();

        $this->deleteJson("/api/budgets/{$budget->id}")
            ->assertNoContent();

        $this->assertDatabaseMissing('budgets', ['id' => $budget->id]);

        $log = AuditLog::first();
        $this->assertSame('budget.deleted', $log->action);
        $this->assertSame($budget->id, $log->target_id);
        $this->assertNull($log->after);
    }
}
