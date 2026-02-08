<?php

namespace Tests\Feature;

use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ExpenseOptimisticLockTest extends TestCase
{
    use RefreshDatabase;

    private User $user;
    private ExpenseCategory $category;

    protected function setUp(): void
    {
        parent::setUp();

        $this->user = User::factory()->create();
        $this->category = ExpenseCategory::factory()->for($this->user, 'user')->create();
        Sanctum::actingAs($this->user);
    }

    public function test_update_increments_lock_version(): void
    {
        $expense = Expense::factory()
            ->for($this->category, 'expenseCategory')
            ->for($this->user, 'user')
            ->create(['lock_version' => 1]);

        $response = $this->patchJson("/api/expenses/{$expense->id}", [
            'amount' => 2000,
            'lock_version' => 1,
        ]);

        $response->assertOk()
            ->assertJsonPath('data.lock_version', 2)
            ->assertJsonPath('data.amount', 2000);

        $this->assertDatabaseHas('expenses', [
            'id' => $expense->id,
            'lock_version' => 2,
            'amount' => 2000,
        ]);
    }

    public function test_conflict_returns_409_and_does_not_overwrite(): void
    {
        $expense = Expense::factory()
            ->for($this->category, 'expenseCategory')
            ->for($this->user, 'user')
            ->create(['lock_version' => 1, 'amount' => 1000]);

        $this->patchJson("/api/expenses/{$expense->id}", [
            'amount' => 1200,
            'lock_version' => 1,
        ])->assertOk();

        $response = $this->patchJson("/api/expenses/{$expense->id}", [
            'amount' => 1300,
            'lock_version' => 1,
        ]);

        $response->assertStatus(409)
            ->assertJsonPath('code', 'RESOURCE_CONFLICT')
            ->assertJsonPath('current_lock_version', 2);

        $this->assertDatabaseHas('expenses', [
            'id' => $expense->id,
            'lock_version' => 2,
            'amount' => 1200,
        ]);
    }
}
