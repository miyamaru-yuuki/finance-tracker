<?php

namespace Tests\Feature;

use App\Models\Expense;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ExpenseApiTest extends TestCase
{
    use RefreshDatabase;

    private function payload(array $overrides = []): array
    {
        return array_merge([
            'spent_on' => now()->toDateString(),
            'amount' => 1500,
            'category' => 'food',
            'note' => 'test note',
        ], $overrides);
    }

    public function test_can_create_expense(): void
    {
        $response = $this->postJson('/api/expenses', $this->payload());

        $response->assertCreated()
            ->assertJsonPath('data.amount', 1500)
            ->assertJsonStructure(['data' => [
                'id', 'spent_on', 'amount', 'category', 'note', 'created_at', 'updated_at',
            ]]);

        $this->assertDatabaseHas('expenses', ['amount' => 1500, 'category' => 'food']);
    }

    public function test_validation_errors_on_create(): void
    {
        $response = $this->postJson('/api/expenses', $this->payload([
            'amount' => 0,
        ]));

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['amount']);
    }

    public function test_invalid_spent_on_returns_validation_error(): void
    {
        $response = $this->postJson('/api/expenses', $this->payload([
            'spent_on' => 'not-a-date',
        ]));

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['spent_on']);
    }

    public function test_can_update_expense(): void
    {
        $expense = Expense::factory()->create();

        $response = $this->patchJson("/api/expenses/{$expense->id}", $this->payload([
            'amount' => 999,
            'category' => 'transport',
        ]));

        $response->assertOk()
            ->assertJsonPath('data.amount', 999)
            ->assertJsonPath('data.category', 'transport');

        $this->assertDatabaseHas('expenses', [
            'id' => $expense->id,
            'amount' => 999,
            'category' => 'transport',
        ]);
    }

    public function test_can_delete_expense(): void
    {
        $expense = Expense::factory()->create();

        $response = $this->deleteJson("/api/expenses/{$expense->id}");

        $response->assertNoContent();

        $this->assertDatabaseMissing('expenses', ['id' => $expense->id]);
    }

    public function test_not_found_on_update_and_delete(): void
    {
        $this->patchJson('/api/expenses/999999', $this->payload())
            ->assertNotFound();

        $this->deleteJson('/api/expenses/999999')
            ->assertNotFound();
    }
}
