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

    public function test_can_list_categories_including_inactive_sorted(): void
    {
        $this->authenticate();
        $c3 = ExpenseCategory::factory()->for($this->user, 'user')->create(['name' => 'カフェ', 'slug' => 'cafe', 'sort_order' => 30]);
        $c1 = ExpenseCategory::factory()->for($this->user, 'user')->create(['name' => '食費', 'slug' => 'food', 'sort_order' => 10]);
        $inactive = ExpenseCategory::factory()->for($this->user, 'user')->inactive()->create(['name' => '古い', 'slug' => 'old', 'sort_order' => 5]);
        $fixed = ExpenseCategory::factory()->fixed()->create(['name' => '共通', 'slug' => 'fixed', 'sort_order' => 15]);
        $c2 = ExpenseCategory::factory()->for($this->user, 'user')->create(['name' => '交通', 'slug' => 'transport', 'sort_order' => 20]);

        $response = $this->getJson('/api/expense-categories');

        $response->assertOk();
        $names = array_column($response->json('data'), 'name');
        $this->assertSame(['古い', '食費', '共通', '交通', 'カフェ'], $names);
        $this->assertSame([false, true, true, true, true], array_column($response->json('data'), 'is_active'));
    }

    public function test_can_show_fixed_and_own_category(): void
    {
        $this->authenticate();
        $own = ExpenseCategory::factory()->for($this->user, 'user')->create(['slug' => 'own']);
        $fixed = ExpenseCategory::factory()->fixed()->create(['slug' => 'fixed']);

        $this->getJson("/api/expense-categories/{$own->id}")
            ->assertOk()
            ->assertJsonPath('data.id', $own->id);

        $this->getJson("/api/expense-categories/{$fixed->id}")
            ->assertOk()
            ->assertJsonPath('data.id', $fixed->id);
    }

    public function test_show_other_users_category_returns_404(): void
    {
        $this->authenticate();
        $foreign = ExpenseCategory::factory()->create(['slug' => 'foreign']);

        $this->getJson("/api/expense-categories/{$foreign->id}")
            ->assertNotFound();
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

    public function test_user_cannot_update_fixed_category(): void
    {
        $this->authenticate();
        $fixed = ExpenseCategory::factory()->fixed()->create(['slug' => 'fixed']);

        $this->patchJson("/api/expense-categories/{$fixed->id}", [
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

    public function test_can_delete_own_category_without_expenses(): void
    {
        $this->authenticate();
        $category = ExpenseCategory::factory()->for($this->user, 'user')->create();

        $this->deleteJson("/api/expense-categories/{$category->id}")
            ->assertNoContent();

        $this->assertDatabaseMissing('expense_categories', ['id' => $category->id]);
    }

    public function test_cannot_delete_category_with_expenses(): void
    {
        $this->authenticate();
        $category = ExpenseCategory::factory()->for($this->user, 'user')->create();
        // attach expense
        \App\Models\Expense::factory()->for($this->user, 'user')->for($category, 'expenseCategory')->create();

        $this->deleteJson("/api/expense-categories/{$category->id}")
            ->assertStatus(422);

        $this->assertDatabaseHas('expense_categories', ['id' => $category->id]);
    }

    public function test_user_cannot_delete_other_users_category(): void
    {
        $this->authenticate();
        $foreignCategory = ExpenseCategory::factory()->create();

        $this->deleteJson("/api/expense-categories/{$foreignCategory->id}")
            ->assertNotFound();
    }

    public function test_user_cannot_delete_fixed_category(): void
    {
        $this->authenticate();
        $fixed = ExpenseCategory::factory()->fixed()->create();

        $this->deleteJson("/api/expense-categories/{$fixed->id}")
            ->assertNotFound();
    }

    public function test_admin_can_create_fixed_category(): void
    {
        $admin = User::factory()->admin()->create();
        Sanctum::actingAs($admin);

        $response = $this->postJson('/api/admin/expense-categories/fixed', [
            'name' => '家賃',
            'slug' => 'rent',
            'sort_order' => 1,
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.is_fixed', true);

        $this->assertDatabaseHas('expense_categories', [
            'slug' => 'rent',
            'user_id' => null,
        ]);
    }

    public function test_user_cannot_create_fixed_category_via_admin_endpoint(): void
    {
        $this->authenticate();

        $this->postJson('/api/admin/expense-categories/fixed', [
            'name' => '家賃',
            'slug' => 'rent',
        ])->assertForbidden();
    }

    public function test_admin_can_update_fixed_category(): void
    {
        $admin = User::factory()->admin()->create();
        Sanctum::actingAs($admin);
        $fixed = ExpenseCategory::factory()->fixed()->create(['name' => '旧']);

        $this->patchJson("/api/expense-categories/{$fixed->id}", [
            'name' => '新',
        ])->assertOk()->assertJsonPath('data.name', '新');
    }

    public function test_admin_can_delete_fixed_category(): void
    {
        $admin = User::factory()->admin()->create();
        Sanctum::actingAs($admin);
        $fixed = ExpenseCategory::factory()->fixed()->create();

        $this->deleteJson("/api/expense-categories/{$fixed->id}")
            ->assertNoContent();

        $this->assertDatabaseMissing('expense_categories', ['id' => $fixed->id]);
    }
}
