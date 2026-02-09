<?php

namespace Tests\Feature;

use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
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
                'id', 'spent_at', 'amount', 'expense_category_id', 'memo', 'lock_version', 'created_at', 'updated_at',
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
            'lock_version' => $expense->lock_version,
        ]));

        $response->assertOk()
            ->assertJsonPath('data.amount', 999)
            ->assertJsonPath('data.expense_category_id', $anotherCategory->id)
            ->assertJsonPath('data.memo', 'updated memo')
            ->assertJsonPath('data.lock_version', 2);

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

    public function test_cannot_update_others_expense(): void
    {
        $this->authenticate();
        $foreignExpense = Expense::factory()->create();

        $this->patchJson("/api/expenses/{$foreignExpense->id}", [
            'lock_version' => $foreignExpense->lock_version,
            'amount' => 2000,
        ])->assertNotFound();
    }

    public function test_requires_authentication(): void
    {
        $this->getJson('/api/expenses')->assertStatus(401);
    }

    public function test_pagination_and_sorting_and_filters(): void
    {
        $this->authenticate();
        $category2 = ExpenseCategory::factory()->for($this->user, 'user')->create(['slug' => 'transport']);

        // create 4 expenses with different dates/amounts/category/memo
        $e1 = Expense::factory()->for($this->user, 'user')->for($this->category, 'expenseCategory')->create([
            'spent_on' => Carbon::parse('2026-02-01'),
            'amount' => 100,
            'note' => 'coffee',
        ]);
        $e2 = Expense::factory()->for($this->user, 'user')->for($category2, 'expenseCategory')->create([
            'spent_on' => Carbon::parse('2026-02-02'),
            'amount' => 200,
            'note' => 'lunch',
        ]);
        $e3 = Expense::factory()->for($this->user, 'user')->for($this->category, 'expenseCategory')->create([
            'spent_on' => Carbon::parse('2026-02-03'),
            'amount' => 50,
            'note' => 'memo match',
        ]);
        $e4 = Expense::factory()->for($this->user, 'user')->for($category2, 'expenseCategory')->create([
            'spent_on' => Carbon::parse('2026-02-04'),
            'amount' => 400,
            'note' => 'dinner memo',
        ]);

        // per_page pagination
        $page1 = $this->getJson('/api/expenses?per_page=2&sort=spent_at&order=asc');
        $page1->assertOk()->assertJsonPath('meta.per_page', 2);
        $this->assertSame($e1->id, $page1->json('data.0.id'));

        $page2 = $this->getJson('/api/expenses?per_page=2&page=2&sort=spent_at&order=asc');
        $page2->assertOk();
        $this->assertSame($e3->id, $page2->json('data.0.id'));

        // sort by amount desc
        $sorted = $this->getJson('/api/expenses?sort=amount&order=desc');
        $this->assertSame($e4->id, $sorted->json('data.0.id'));

        // filter by date range
        $range = $this->getJson('/api/expenses?from=2026-02-02&to=2026-02-03&sort=spent_at&order=asc');
        $range->assertOk();
        $ids = array_column($range->json('data'), 'id');
        $this->assertEqualsCanonicalizing([$e2->id, $e3->id], $ids);

        // filter by memo search
        $q = $this->getJson('/api/expenses?q=memo');
        $q->assertOk();
        $ids = array_column($q->json('data'), 'id');
        $this->assertContains($e3->id, $ids);
        $this->assertContains($e4->id, $ids);

        // filter by category_id
        $cat = $this->getJson('/api/expenses?category_id='.$category2->id);
        $cat->assertOk();
        foreach ($cat->json('data') as $row) {
            $this->assertEquals($category2->id, $row['expense_category_id']);
        }
    }

    public function test_validation_errors_on_filters(): void
    {
        $this->authenticate();

        $this->getJson('/api/expenses?per_page=999')->assertStatus(422);
        $this->getJson('/api/expenses?sort=invalid')->assertStatus(422);
        $this->getJson('/api/expenses?order=sideways')->assertStatus(422);
    }
}
