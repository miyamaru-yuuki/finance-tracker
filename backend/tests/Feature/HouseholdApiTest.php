<?php

namespace Tests\Feature;

use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\Budget;
use App\Models\Household;
use App\Models\HouseholdInvitation;
use App\Models\HouseholdMember;
use App\Models\OutboxMessage;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class HouseholdApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_logged_in_user_can_create_household_and_becomes_admin(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);

        $response = $this->postJson('/api/households', ['name' => '山田家']);

        $response->assertCreated()
            ->assertJsonPath('data.name', '山田家')
            ->assertJsonPath('data.role', Household::ROLE_ADMIN);

        $this->assertDatabaseHas('households', [
            'name' => '山田家',
            'created_by' => $user->id,
        ]);
        $this->assertDatabaseHas('household_members', [
            'user_id' => $user->id,
            'role' => Household::ROLE_ADMIN,
        ]);
    }

    public function test_household_name_must_be_unique_per_creator(): void
    {
        $user = User::factory()->create();
        Household::factory()->for($user, 'creator')->create(['name' => '山田家']);
        Sanctum::actingAs($user);

        $this->postJson('/api/households', ['name' => '山田家'])
            ->assertStatus(422)
            ->assertJsonValidationErrors('name');

        $otherUser = User::factory()->create();
        Sanctum::actingAs($otherUser);

        $this->postJson('/api/households', ['name' => '山田家'])
            ->assertCreated()
            ->assertJsonPath('data.name', '山田家');
    }

    public function test_household_name_must_be_unique_on_update_for_same_creator(): void
    {
        $user = User::factory()->create();
        $household = Household::factory()->for($user, 'creator')->create(['name' => '山田家']);
        $otherHousehold = Household::factory()->for($user, 'creator')->create(['name' => '佐藤家']);
        HouseholdMember::factory()->admin()->for($household)->for($user, 'user')->create();
        HouseholdMember::factory()->admin()->for($otherHousehold)->for($user, 'user')->create();
        Sanctum::actingAs($user);

        $this->patchJson("/api/households/{$otherHousehold->id}", ['name' => '山田家'])
            ->assertStatus(422)
            ->assertJsonValidationErrors('name');

        $this->patchJson("/api/households/{$otherHousehold->id}", ['name' => '田中家'])
            ->assertOk()
            ->assertJsonPath('data.name', '田中家');
    }

    public function test_admin_can_invite_member_and_outbox_is_created(): void
    {
        [$admin, $household] = $this->householdWithAdmin();
        Sanctum::actingAs($admin);

        $response = $this->postJson("/api/households/{$household->id}/invitations", [
            'email' => 'member@example.com',
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.invited_email', 'member@example.com')
            ->assertJsonStructure(['data' => ['token', 'invite_url']]);

        $this->assertDatabaseHas('household_invitations', [
            'household_id' => $household->id,
            'invited_email' => 'member@example.com',
            'invited_by' => $admin->id,
        ]);
        $this->assertDatabaseHas('outbox_messages', [
            'event_type' => 'HouseholdInvitationMail',
            'status' => OutboxMessage::STATUS_PENDING,
        ]);
    }

    public function test_member_cannot_invite_member(): void
    {
        [$admin, $household] = $this->householdWithAdmin();
        $member = User::factory()->create();
        HouseholdMember::factory()->for($household)->for($member, 'user')->create();
        Sanctum::actingAs($member);

        $this->postJson("/api/households/{$household->id}/invitations", [
            'email' => 'new@example.com',
        ])->assertForbidden();

        $this->assertSame($admin->id, $household->created_by);
    }

    public function test_admin_can_soft_delete_household_and_member_cannot(): void
    {
        [$admin, $household] = $this->householdWithAdmin();
        $member = User::factory()->create();
        HouseholdMember::factory()->for($household)->for($member, 'user')->create();

        Sanctum::actingAs($member);
        $this->deleteJson("/api/households/{$household->id}")->assertForbidden();

        Sanctum::actingAs($admin);
        $this->deleteJson("/api/households/{$household->id}")->assertNoContent();

        $this->assertSoftDeleted('households', ['id' => $household->id]);
    }

    public function test_deleted_household_is_hidden_and_child_endpoints_are_unavailable(): void
    {
        [$admin, $household] = $this->householdWithAdmin();
        $household->delete();
        Sanctum::actingAs($admin);

        $this->getJson('/api/households')
            ->assertOk()
            ->assertJsonCount(0, 'data');
        $this->getJson("/api/households/{$household->id}")->assertNotFound();
        $this->getJson("/api/households/{$household->id}/members")->assertNotFound();
        $this->postJson("/api/households/{$household->id}/invitations", ['email' => 'member@example.com'])->assertNotFound();
        $this->getJson("/api/households/{$household->id}/expenses")->assertNotFound();
        $this->getJson("/api/households/{$household->id}/reports/monthly?month=2026-06")->assertNotFound();
    }

    public function test_user_can_accept_invitation_token(): void
    {
        [$admin, $household] = $this->householdWithAdmin();
        $invitee = User::factory()->create(['email' => 'different-login@example.com']);
        $invitation = HouseholdInvitation::factory()
            ->for($household)
            ->for($admin, 'invitedBy')
            ->create(['invited_email' => 'member@example.com']);
        Sanctum::actingAs($invitee);

        $this->postJson("/api/household-invitations/{$invitation->token}/accept")
            ->assertOk()
            ->assertJsonPath('data.id', $household->id);

        $this->assertDatabaseHas('household_members', [
            'household_id' => $household->id,
            'user_id' => $invitee->id,
            'role' => Household::ROLE_MEMBER,
        ]);
        $this->assertNotNull($invitation->fresh()->accepted_at);
    }

    public function test_invitation_for_deleted_household_cannot_be_viewed_or_accepted(): void
    {
        [$admin, $household] = $this->householdWithAdmin();
        $invitation = HouseholdInvitation::factory()
            ->for($household)
            ->for($admin, 'invitedBy')
            ->create(['invited_email' => 'member@example.com']);
        $household->delete();
        Sanctum::actingAs(User::factory()->create());

        $this->getJson("/api/household-invitations/{$invitation->token}")->assertNotFound();
        $this->postJson("/api/household-invitations/{$invitation->token}/accept")->assertNotFound();
    }

    public function test_expired_invitation_cannot_be_accepted(): void
    {
        [$admin, $household] = $this->householdWithAdmin();
        $invitee = User::factory()->create(['email' => 'member@example.com']);
        $invitation = HouseholdInvitation::factory()
            ->expired()
            ->for($household)
            ->for($admin, 'invitedBy')
            ->create(['invited_email' => 'member@example.com']);
        Sanctum::actingAs($invitee);

        $this->postJson("/api/household-invitations/{$invitation->token}/accept")
            ->assertStatus(422);

        $this->assertDatabaseMissing('household_members', [
            'household_id' => $household->id,
            'user_id' => $invitee->id,
        ]);
    }

    public function test_accepting_invitation_is_idempotent_for_existing_member(): void
    {
        [$admin, $household] = $this->householdWithAdmin();
        $invitee = User::factory()->create(['email' => 'member@example.com']);
        HouseholdMember::factory()->for($household)->for($invitee, 'user')->create();
        $invitation = HouseholdInvitation::factory()
            ->for($household)
            ->for($admin, 'invitedBy')
            ->create([
                'invited_email' => 'member@example.com',
                'accepted_at' => now(),
            ]);
        Sanctum::actingAs($invitee);

        $this->postJson("/api/household-invitations/{$invitation->token}/accept")
            ->assertOk()
            ->assertJsonPath('data.id', $household->id);

        $this->assertDatabaseCount('household_members', 2);
    }

    public function test_existing_member_can_accept_unaccepted_invitation_without_duplicate_membership(): void
    {
        [$admin, $household] = $this->householdWithAdmin();
        $invitee = User::factory()->create(['email' => 'member@example.com']);
        HouseholdMember::factory()->for($household)->for($invitee, 'user')->create();
        $invitation = HouseholdInvitation::factory()
            ->for($household)
            ->for($admin, 'invitedBy')
            ->create(['invited_email' => 'member@example.com']);
        Sanctum::actingAs($invitee);

        $this->postJson("/api/household-invitations/{$invitation->token}/accept")
            ->assertOk()
            ->assertJsonPath('data.id', $household->id);

        $this->assertNotNull($invitation->fresh()->accepted_at);
        $this->assertDatabaseCount('household_members', 2);
    }

    public function test_household_member_can_view_household_expense_and_outsider_cannot(): void
    {
        [$admin, $household] = $this->householdWithAdmin();
        $member = User::factory()->create();
        HouseholdMember::factory()->for($household)->for($member, 'user')->create();
        $category = ExpenseCategory::factory()->for($admin, 'user')->create();
        $expense = Expense::factory()->for($admin, 'user')->for($category, 'expenseCategory')->create([
            'household_id' => $household->id,
        ]);

        Sanctum::actingAs($member);
        $this->getJson('/api/expenses')
            ->assertOk()
            ->assertJsonPath('data.0.id', $expense->id);
        $this->getJson("/api/expenses/{$expense->id}")->assertOk();

        Sanctum::actingAs(User::factory()->create());
        $this->getJson("/api/expenses/{$expense->id}")->assertNotFound();
        $this->getJson('/api/expenses')->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_household_member_created_expense_is_automatically_assigned_to_household(): void
    {
        [, $household] = $this->householdWithAdmin();
        [, $otherHousehold] = $this->householdWithAdmin();
        $member = User::factory()->create();
        HouseholdMember::factory()->for($household)->for($member, 'user')->create();
        $category = ExpenseCategory::factory()->for($member, 'user')->create();
        Sanctum::actingAs($member);

        $this->postJson('/api/expenses', [
            'expense_category_id' => $category->id,
            'spent_at' => '2026-06-16',
            'amount' => 1200,
            'memo' => 'household lunch',
            'household_id' => $otherHousehold->id,
        ])->assertCreated()
            ->assertJsonPath('data.household_id', $household->id);

        $this->assertDatabaseHas('expenses', [
            'user_id' => $member->id,
            'household_id' => $household->id,
            'amount' => 1200,
        ]);
    }

    public function test_household_id_is_ignored_on_expense_update(): void
    {
        [, $household] = $this->householdWithAdmin();
        [, $otherHousehold] = $this->householdWithAdmin();
        $member = User::factory()->create();
        HouseholdMember::factory()->for($household)->for($member, 'user')->create();
        $category = ExpenseCategory::factory()->for($member, 'user')->create();
        $expense = Expense::factory()->for($member, 'user')->for($category, 'expenseCategory')->create([
            'household_id' => $household->id,
            'amount' => 1200,
        ]);
        Sanctum::actingAs($member);

        $this->patchJson("/api/expenses/{$expense->id}", [
            'lock_version' => $expense->lock_version,
            'amount' => 1400,
            'household_id' => $otherHousehold->id,
        ])->assertOk()
            ->assertJsonPath('data.household_id', $household->id)
            ->assertJsonPath('data.amount', 1400);

        $this->assertDatabaseHas('expenses', [
            'id' => $expense->id,
            'household_id' => $household->id,
            'amount' => 1400,
        ]);
        $this->assertDatabaseMissing('expenses', [
            'id' => $expense->id,
            'household_id' => $otherHousehold->id,
        ]);
    }

    public function test_household_member_expense_index_shows_household_expenses_not_legacy_null_expenses(): void
    {
        [$admin, $household] = $this->householdWithAdmin();
        $member = User::factory()->create();
        HouseholdMember::factory()->for($household)->for($member, 'user')->create();
        $category = ExpenseCategory::factory()->for($member, 'user')->create();
        $adminCategory = ExpenseCategory::factory()->for($admin, 'user')->create();
        $legacyPersonal = Expense::factory()->for($member, 'user')->for($category, 'expenseCategory')->create([
            'household_id' => null,
            'amount' => 999,
        ]);
        $householdExpense = Expense::factory()->for($admin, 'user')->for($adminCategory, 'expenseCategory')->create([
            'household_id' => $household->id,
            'amount' => 1200,
        ]);

        Sanctum::actingAs($member);
        $response = $this->getJson('/api/expenses');

        $response->assertOk();
        $ids = array_column($response->json('data'), 'id');
        $this->assertContains($householdExpense->id, $ids);
        $this->assertNotContains($legacyPersonal->id, $ids);
    }

    public function test_user_without_household_keeps_personal_expense_behavior(): void
    {
        $user = User::factory()->create();
        $category = ExpenseCategory::factory()->for($user, 'user')->create();
        Sanctum::actingAs($user);

        $this->postJson('/api/expenses', [
            'expense_category_id' => $category->id,
            'spent_at' => '2026-06-16',
            'amount' => 800,
        ])->assertCreated()
            ->assertJsonPath('data.household_id', null);

        $this->getJson('/api/expenses')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.amount', 800);
    }

    public function test_deleted_household_keeps_existing_data_but_is_not_used_for_new_expenses(): void
    {
        [$admin, $household] = $this->householdWithAdmin();
        $category = ExpenseCategory::factory()->for($admin, 'user')->create();
        $expense = Expense::factory()->for($admin, 'user')->for($category, 'expenseCategory')->create([
            'household_id' => $household->id,
            'amount' => 1200,
        ]);
        $budget = Budget::factory()->for($admin, 'user')->for($category, 'expenseCategory')->create([
            'household_id' => $household->id,
            'month' => '2026-06-01',
            'amount' => 50000,
        ]);

        $household->delete();
        Sanctum::actingAs($admin);

        $this->assertDatabaseHas('expenses', ['id' => $expense->id, 'household_id' => $household->id]);
        $this->assertDatabaseHas('budgets', ['id' => $budget->id, 'household_id' => $household->id]);
        $this->assertNull($admin->activeHouseholdId());

        $this->postJson('/api/expenses', [
            'expense_category_id' => $category->id,
            'spent_at' => '2026-06-16',
            'amount' => 800,
        ])->assertCreated()
            ->assertJsonPath('data.household_id', null);

        $this->getJson('/api/expenses')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.household_id', null);
    }

    public function test_member_can_update_and_delete_own_household_expense(): void
    {
        [$admin, $household] = $this->householdWithAdmin();
        $member = User::factory()->create();
        HouseholdMember::factory()->for($household)->for($member, 'user')->create();
        $category = ExpenseCategory::factory()->for($member, 'user')->create();
        $expense = Expense::factory()->for($member, 'user')->for($category, 'expenseCategory')->create([
            'household_id' => $household->id,
        ]);
        Sanctum::actingAs($member);

        $this->patchJson("/api/expenses/{$expense->id}", [
            'lock_version' => $expense->lock_version,
            'amount' => 999,
        ])->assertOk()->assertJsonPath('data.amount', 999);

        $this->deleteJson("/api/expenses/{$expense->fresh()->id}")->assertNoContent();
        $this->assertDatabaseMissing('expenses', ['id' => $expense->id]);
        $this->assertSame($admin->id, $household->created_by);
    }

    public function test_member_cannot_update_or_delete_other_member_expense(): void
    {
        [, $household] = $this->householdWithAdmin();
        $owner = User::factory()->create();
        $member = User::factory()->create();
        HouseholdMember::factory()->for($household)->for($owner, 'user')->create();
        HouseholdMember::factory()->for($household)->for($member, 'user')->create();
        $category = ExpenseCategory::factory()->for($owner, 'user')->create();
        $expense = Expense::factory()->for($owner, 'user')->for($category, 'expenseCategory')->create([
            'household_id' => $household->id,
        ]);
        Sanctum::actingAs($member);

        $this->patchJson("/api/expenses/{$expense->id}", [
            'lock_version' => $expense->lock_version,
            'amount' => 999,
        ])->assertForbidden();
        $this->deleteJson("/api/expenses/{$expense->id}")->assertForbidden();
    }

    public function test_admin_can_update_and_delete_household_expense(): void
    {
        [$admin, $household] = $this->householdWithAdmin();
        $owner = User::factory()->create();
        HouseholdMember::factory()->for($household)->for($owner, 'user')->create();
        $category = ExpenseCategory::factory()->for($owner, 'user')->create();
        $expense = Expense::factory()->for($owner, 'user')->for($category, 'expenseCategory')->create([
            'household_id' => $household->id,
        ]);
        Sanctum::actingAs($admin);

        $this->patchJson("/api/expenses/{$expense->id}", [
            'lock_version' => $expense->lock_version,
            'amount' => 1234,
        ])->assertOk()->assertJsonPath('data.amount', 1234);

        $this->deleteJson("/api/expenses/{$expense->fresh()->id}")->assertNoContent();
    }

    public function test_household_monthly_and_member_reports_are_aggregated(): void
    {
        [$admin, $household] = $this->householdWithAdmin();
        $member = User::factory()->create();
        HouseholdMember::factory()->for($household)->for($member, 'user')->create();
        $food = ExpenseCategory::factory()->for($admin, 'user')->create(['name' => 'Food']);
        $transport = ExpenseCategory::factory()->for($member, 'user')->create(['name' => 'Transport']);

        Expense::factory()->for($admin, 'user')->for($food, 'expenseCategory')->create([
            'household_id' => $household->id,
            'spent_on' => Carbon::parse('2026-06-01'),
            'amount' => 1000,
        ]);
        Expense::factory()->for($member, 'user')->for($transport, 'expenseCategory')->create([
            'household_id' => $household->id,
            'spent_on' => Carbon::parse('2026-06-02'),
            'amount' => 700,
        ]);
        Expense::factory()->for($member, 'user')->for($transport, 'expenseCategory')->create([
            'household_id' => null,
            'spent_on' => Carbon::parse('2026-06-02'),
            'amount' => 999,
        ]);

        Sanctum::actingAs($member);

        $this->getJson("/api/households/{$household->id}/reports/monthly?month=2026-06")
            ->assertOk()
            ->assertJsonPath('data.total_amount', 1700)
            ->assertJsonPath('data.count', 2);

        $categories = $this->getJson("/api/households/{$household->id}/reports/categories?month=2026-06")
            ->assertOk()
            ->json('data.by_category');
        $this->assertEqualsCanonicalizing([1000, 700], array_map(fn ($row) => (int) $row['amount'], $categories));

        $members = collect($this->getJson("/api/households/{$household->id}/reports/members?month=2026-06")
            ->assertOk()
            ->json('data.by_member'))
            ->keyBy('user_id');
        $this->assertSame(1000, (int) $members[$admin->id]['amount']);
        $this->assertSame(700, (int) $members[$member->id]['amount']);
    }

    public function test_default_monthly_report_uses_household_scope_for_household_member(): void
    {
        [$admin, $household] = $this->householdWithAdmin();
        $member = User::factory()->create();
        HouseholdMember::factory()->for($household)->for($member, 'user')->create();
        $food = ExpenseCategory::factory()->for($admin, 'user')->create(['name' => 'Food']);
        $memberCategory = ExpenseCategory::factory()->for($member, 'user')->create(['name' => 'Personal']);

        Expense::factory()->for($admin, 'user')->for($food, 'expenseCategory')->create([
            'household_id' => $household->id,
            'spent_on' => Carbon::parse('2026-06-01'),
            'amount' => 1000,
        ]);
        Expense::factory()->for($member, 'user')->for($memberCategory, 'expenseCategory')->create([
            'household_id' => null,
            'spent_on' => Carbon::parse('2026-06-02'),
            'amount' => 999,
        ]);
        Sanctum::actingAs($member);

        $this->getJson('/api/reports/summary?month=2026-06')
            ->assertOk()
            ->assertJsonPath('data.household_id', $household->id)
            ->assertJsonPath('data.total_amount', 1000)
            ->assertJsonPath('data.by_member.0.user_id', $admin->id);
    }

    public function test_household_budget_summary_uses_household_budget_and_household_spending(): void
    {
        [$admin, $household] = $this->householdWithAdmin();
        $member = User::factory()->create();
        HouseholdMember::factory()->for($household)->for($member, 'user')->create();
        $food = ExpenseCategory::factory()->for($admin, 'user')->create(['name' => 'Food']);

        Budget::factory()->for($admin, 'user')->for($food, 'expenseCategory')->create([
            'household_id' => $household->id,
            'month' => '2026-06-01',
            'amount' => 1000,
        ]);
        Expense::factory()->for($member, 'user')->for($food, 'expenseCategory')->create([
            'household_id' => $household->id,
            'spent_on' => Carbon::parse('2026-06-02'),
            'amount' => 1200,
        ]);
        Sanctum::actingAs($member);

        $row = collect($this->getJson('/api/reports/budget-summary?month=2026-06')
            ->assertOk()
            ->assertJsonPath('data.household_id', $household->id)
            ->json('data.by_category'))
            ->firstWhere('category_id', $food->id);

        $this->assertSame(1000, $row['budget_amount']);
        $this->assertSame(1200, $row['spent_amount']);
        $this->assertSame('danger', $row['alert_level']);
    }

    public function test_household_member_created_budget_is_automatically_assigned_to_household(): void
    {
        [, $household] = $this->householdWithAdmin();
        $member = User::factory()->create();
        HouseholdMember::factory()->for($household)->for($member, 'user')->create();
        $category = ExpenseCategory::factory()->for($member, 'user')->create();
        Sanctum::actingAs($member);

        $this->postJson('/api/budgets', [
            'month' => '2026-06',
            'expense_category_id' => $category->id,
            'amount' => 50000,
        ])->assertCreated()
            ->assertJsonPath('data.household_id', $household->id);

        $this->assertDatabaseHas('budgets', [
            'user_id' => $member->id,
            'household_id' => $household->id,
            'expense_category_id' => $category->id,
            'month' => '2026-06-01',
        ]);
    }

    private function householdWithAdmin(): array
    {
        $admin = User::factory()->create();
        $household = Household::factory()->for($admin, 'creator')->create();
        HouseholdMember::factory()->admin()->for($household)->for($admin, 'user')->create();

        return [$admin, $household];
    }
}
