<?php

namespace Tests\Feature;

use App\Models\ExpenseCategory;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ExpenseCategoryApiTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        $this->user = User::factory()->create();
        Sanctum::actingAs($this->user);
    }

    private function authenticate(): void
    {
        Sanctum::actingAs($this->user);
    }

    public function test_can_list_active_categories_sorted(): void
    {
        $this->authenticate();
        $c3 = ExpenseCategory::factory()->for($this->user, 'user')->create(['name' => 'カフェ', 'slug' => 'cafe', 'sort_order' => 30]);
        $c1 = ExpenseCategory::factory()->for($this->user, 'user')->create(['name' => '食費', 'slug' => 'food', 'sort_order' => 10]);
        ExpenseCategory::factory()->for($this->user, 'user')->inactive()->create(['name' => '古い', 'slug' => 'old', 'sort_order' => 5]);
        $c2 = ExpenseCategory::factory()->for($this->user, 'user')->create(['name' => '交通', 'slug' => 'transport', 'sort_order' => 20]);

        $response = $this->getJson('/api/expense-categories');

        $response->assertOk();
        $names = array_column($response->json('data'), 'name');
        $this->assertSame(['食費', '交通', 'カフェ'], $names);
    }

    public function test_slug_is_unique_per_user(): void
    {
        $this->authenticate();
        ExpenseCategory::factory()->for($this->user, 'user')->create(['slug' => 'food']);

        $this->postJson('/api/expense-categories', [
            'name' => '食費2',
            'slug' => 'food',
            'sort_order' => 1,
        ])->assertStatus(422)->assertJsonValidationErrors(['slug']);

        // Same slug for another user is allowed
        $other = User::factory()->create();
        Sanctum::actingAs($other);

        $this->postJson('/api/expense-categories', [
            'name' => 'other',
            'slug' => 'food',
        ])->assertCreated();
    }

    public function test_user_cannot_update_other_users_category(): void
    {
        $this->authenticate();
        $foreignCategory = ExpenseCategory::factory()->create(['slug' => 'foreign']);

        $this->patchJson("/api/expense-categories/{$foreignCategory->id}", [
            'name' => 'hijack',
        ])->assertNotFound();
    }

    public function test_can_update_category_and_toggle_active(): void
    {
        $this->authenticate();
        $category = ExpenseCategory::factory()->for($this->user, 'user')->create(['is_active' => true]);

        $response = $this->patchJson("/api/expense-categories/{$category->id}", [
            'name' => '新しい名前',
            'sort_order' => 99,
            'is_active' => false,
        ]);

        $response->assertOk()
            ->assertJsonPath('data.name', '新しい名前')
            ->assertJsonPath('data.is_active', false);

        $this->assertDatabaseHas('expense_categories', [
            'id' => $category->id,
            'is_active' => false,
            'name' => '新しい名前',
        ]);
    }
}
