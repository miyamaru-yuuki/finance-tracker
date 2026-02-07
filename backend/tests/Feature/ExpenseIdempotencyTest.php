<?php

namespace Tests\Feature;

use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ExpenseIdempotencyTest extends TestCase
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

        Sanctum::actingAs($this->user);
    }

    private function payload(array $overrides = []): array
    {
        return array_merge([
            'expense_category_id' => $this->category->id,
            'spent_at' => now()->toDateString(),
            'amount' => 1500,
            'memo' => 'idempotent note',
        ], $overrides);
    }

    public function test_same_idempotency_key_returns_existing_record(): void
    {
        $key = Str::uuid()->toString();

        $first = $this->postJson('/api/expenses', $this->payload(), [
            'Idempotency-Key' => $key,
        ]);

        $first->assertCreated();
        $firstId = $first->json('data.id');

        $second = $this->postJson('/api/expenses', $this->payload([
            'memo' => 'changed memo',
        ]), [
            'Idempotency-Key' => $key,
        ]);

        $second->assertOk();
        $this->assertSame($firstId, $second->json('data.id'));
        $this->assertDatabaseCount('expenses', 1);

        $expense = Expense::first();
        $this->assertSame($key, $expense->idempotency_key);
        $this->assertSame('idempotent note', $expense->note);
    }

    public function test_without_idempotency_key_creates_multiple_records(): void
    {
        $this->postJson('/api/expenses', $this->payload())->assertCreated();
        $this->postJson('/api/expenses', $this->payload())->assertCreated();

        $this->assertDatabaseCount('expenses', 2);
    }
}
