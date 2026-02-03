<?php

namespace Tests\Feature;

use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ExpenseApiTest extends TestCase
{
    use RefreshDatabase;

    private User $user;
    private ExpenseCategory $category;

    protected function setUp(): void
    {
        parent::setUp();

        $this->user = User::factory()->create();
        $this->category = ExpenseCategory::factory()->for($this->user, 'user')->create([
            'name' => '食費',
            'slug' => 'food',
            'sort_order' => 10,
        ]);
    }

    private function authenticate(): void
    {
        Sanctum::actingAs($this->user);
    }

    private function payload(array $overrides = []): array
    {
        return array_merge([
            'expense_category_id' => $this->category->id,
            'spent_at' => now()->toDateString(),
            'amount' => 1500,
            'memo' => 'test note',
        ], $overrides);
    }

    public function test_can_create_expense(): void
    {
        $this->authenticate();
        $response = $this->postJson('/api/expenses', $this->payload());

        $response->assertCreated()
            ->assertJsonPath('data.amount', 1500)
            ->assertJsonPath('data.expense_category_id', $this->category->id)
            ->assertJsonStructure(['data' => [
                'id', 'spent_at', 'amount', 'expense_category_id', 'memo', 'created_at', 'updated_at',
            ]]);

        $this->assertDatabaseHas('expenses', [
            'amount' => 1500,
            'expense_category_id' => $this->category->id,
            'user_id' => $this->user->id,
        ]);
    }

    public function test_validation_errors_on_create(): void
    {
        $this->authenticate();
        $response = $this->postJson('/api/expenses', $this->payload([
            'amount' => 0,
        ]));

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['amount']);
    }

    public function test_cannot_use_other_user_category(): void
    {
        $this->authenticate();
        $otherUserCategory = ExpenseCategory::factory()->create();

        $this->postJson('/api/expenses', $this->payload([
            'expense_category_id' => $otherUserCategory->id,
        ]))->assertStatus(422)
            ->assertJsonValidationErrors(['expense_category_id']);
    }

    public function test_cannot_use_inactive_category(): void
    {
        $this->authenticate();
        $inactive = ExpenseCategory::factory()->for($this->user, 'user')->inactive()->create();

        $this->postJson('/api/expenses', $this->payload([
            'expense_category_id' => $inactive->id,
        ]))->assertStatus(422)
            ->assertJsonValidationErrors(['expense_category_id']);
    }

    public function test_can_update_expense(): void
    {
        $this->authenticate();
        $expense = Expense::factory()->for($this->category, 'expenseCategory')->for($this->user, 'user')->create();
        $anotherCategory = ExpenseCategory::factory()->for($this->user, 'user')->create(['slug' => 'transport']);

        $response = $this->patchJson("/api/expenses/{$expense->id}", $this->payload([
            'expense_category_id' => $anotherCategory->id,
            'amount' => 999,
            'memo' => 'updated memo',
        ]));

        $response->assertOk()
            ->assertJsonPath('data.amount', 999)
            ->assertJsonPath('data.expense_category_id', $anotherCategory->id)
            ->assertJsonPath('data.memo', 'updated memo');

        $this->assertDatabaseHas('expenses', [
            'id' => $expense->id,
            'amount' => 999,
            'expense_category_id' => $anotherCategory->id,
            'user_id' => $this->user->id,
        ]);
    }

    public function test_index_returns_only_authenticated_user_expenses(): void
    {
        $this->authenticate();
        Expense::factory()->count(2)->for($this->category, 'expenseCategory')->for($this->user, 'user')->create();
        Expense::factory()->create(); // other user & category

        $response = $this->getJson('/api/expenses');

        $response->assertOk();
        $this->assertCount(2, $response->json('data'));
    }

    public function test_cannot_view_or_delete_others_expense(): void
    {
        $this->authenticate();
        $foreignExpense = Expense::factory()->create();

        $this->getJson("/api/expenses/{$foreignExpense->id}")->assertNotFound();
        $this->deleteJson("/api/expenses/{$foreignExpense->id}")->assertNotFound();
    }

    public function test_requires_authentication(): void
    {
        $this->getJson('/api/expenses')->assertStatus(401);
    }
}
