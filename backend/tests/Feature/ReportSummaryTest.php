<?php

namespace Tests\Feature;

use App\Models\Budget;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ReportSummaryTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private ExpenseCategory $food;

    private ExpenseCategory $transport;

    protected function setUp(): void
    {
        parent::setUp();
        $this->user = User::factory()->create();
        $this->food = ExpenseCategory::factory()->for($this->user, 'user')->create(['name' => 'Food', 'slug' => 'food']);
        $this->transport = ExpenseCategory::factory()->for($this->user, 'user')->create(['name' => 'Transport', 'slug' => 'transport']);
        Sanctum::actingAs($this->user);
    }

    public function test_monthly_summary(): void
    {
        // Feb data
        Expense::factory()->for($this->user, 'user')->for($this->food, 'expenseCategory')->create([
            'spent_on' => Carbon::parse('2026-02-01'),
            'amount' => 1000,
        ]);
        Expense::factory()->for($this->user, 'user')->for($this->food, 'expenseCategory')->create([
            'spent_on' => Carbon::parse('2026-02-10'),
            'amount' => 500,
        ]);
        Expense::factory()->for($this->user, 'user')->for($this->transport, 'expenseCategory')->create([
            'spent_on' => Carbon::parse('2026-02-05'),
            'amount' => 800,
        ]);
        // Other month should not count
        Expense::factory()->for($this->user, 'user')->for($this->food, 'expenseCategory')->create([
            'spent_on' => Carbon::parse('2026-03-01'),
            'amount' => 999,
        ]);

        $res = $this->getJson('/api/reports/summary?month=2026-02');
        $res->assertOk();

        $data = $res->json('data');
        $this->assertEquals('2026-02', $data['month']);
        $this->assertEquals(2300, $data['total_amount']);
        $this->assertEquals(3, $data['count']);

        $byCategory = collect($data['by_category'])->keyBy('category_id');
        $this->assertEquals(1500, $byCategory[$this->food->id]['amount']);
        $this->assertEquals(2, $byCategory[$this->food->id]['count']);
        $this->assertEquals(800, $byCategory[$this->transport->id]['amount']);

        $daily = collect($data['daily'])->keyBy('date');
        $this->assertEquals(1000, $daily['2026-02-01']['amount']);
        $this->assertEquals(800, $daily['2026-02-05']['amount']);
        $this->assertEquals(500, $daily['2026-02-10']['amount']);
    }

    public function test_category_filter_in_summary(): void
    {
        Expense::factory()->for($this->user, 'user')->for($this->food, 'expenseCategory')->count(2)->create([
            'spent_on' => Carbon::parse('2026-02-02'),
            'amount' => 100,
        ]);
        Expense::factory()->for($this->user, 'user')->for($this->transport, 'expenseCategory')->create([
            'spent_on' => Carbon::parse('2026-02-03'),
            'amount' => 300,
        ]);

        $res = $this->getJson('/api/reports/summary?month=2026-02&category_id='.$this->transport->id);
        $res->assertOk();

        $this->assertEquals(300, $res->json('data.total_amount'));
        $this->assertEquals(1, $res->json('data.count'));
        $this->assertCount(1, $res->json('data.by_category'));
    }

    public function test_validation_errors(): void
    {
        $this->getJson('/api/reports/summary')->assertStatus(422);
        $this->getJson('/api/reports/summary?month=2026-13')->assertStatus(422);
    }

    public function test_budget_summary_returns_budget_usage_by_category(): void
    {
        Budget::factory()->for($this->user, 'user')->for($this->food, 'expenseCategory')->create([
            'month' => '2026-02-01',
            'amount' => 2000,
        ]);
        Budget::factory()->for($this->user, 'user')->for($this->transport, 'expenseCategory')->create([
            'month' => '2026-02-01',
            'amount' => 1000,
        ]);

        Expense::factory()->for($this->user, 'user')->for($this->food, 'expenseCategory')->create([
            'spent_on' => Carbon::parse('2026-02-05'),
            'amount' => 1600,
        ]);
        Expense::factory()->for($this->user, 'user')->for($this->transport, 'expenseCategory')->create([
            'spent_on' => Carbon::parse('2026-02-06'),
            'amount' => 1200,
        ]);

        $res = $this->getJson('/api/reports/budget-summary?month=2026-02');
        $res->assertOk();

        $data = $res->json('data');
        $this->assertEquals('2026-02', $data['month']);
        $this->assertEquals(1, $data['over_budget_count']);
        $this->assertEquals(1, $data['warning_count']);

        $byCategory = collect($data['by_category'])->keyBy('category_id');
        $this->assertEquals(2000, $byCategory[$this->food->id]['budget_amount']);
        $this->assertEquals(80, $byCategory[$this->food->id]['alert_threshold']);
        $this->assertEquals(1600, $byCategory[$this->food->id]['spent_amount']);
        $this->assertEquals(400, $byCategory[$this->food->id]['remaining_amount']);
        $this->assertEquals(80.0, $byCategory[$this->food->id]['usage_rate']);
        $this->assertEquals('warning', $byCategory[$this->food->id]['alert_level']);

        $this->assertEquals(-200, $byCategory[$this->transport->id]['remaining_amount']);
        $this->assertEquals(80, $byCategory[$this->transport->id]['alert_threshold']);
        $this->assertEquals(120.0, $byCategory[$this->transport->id]['usage_rate']);
        $this->assertEquals('danger', $byCategory[$this->transport->id]['alert_level']);
    }

    public function test_budget_summary_uses_custom_alert_threshold_for_warning_and_danger(): void
    {
        Budget::factory()->for($this->user, 'user')->for($this->food, 'expenseCategory')->create([
            'month' => '2026-02-01',
            'amount' => 1000,
            'alert_threshold' => 70,
        ]);
        Budget::factory()->for($this->user, 'user')->for($this->transport, 'expenseCategory')->create([
            'month' => '2026-02-01',
            'amount' => 1000,
            'alert_threshold' => 70,
        ]);

        Expense::factory()->for($this->user, 'user')->for($this->food, 'expenseCategory')->create([
            'spent_on' => Carbon::parse('2026-02-05'),
            'amount' => 700,
        ]);
        Expense::factory()->for($this->user, 'user')->for($this->transport, 'expenseCategory')->create([
            'spent_on' => Carbon::parse('2026-02-06'),
            'amount' => 1000,
        ]);

        $res = $this->getJson('/api/reports/budget-summary?month=2026-02');
        $res->assertOk();

        $byCategory = collect($res->json('data.by_category'))->keyBy('category_id');
        $this->assertEquals(70, $byCategory[$this->food->id]['alert_threshold']);
        $this->assertEquals(70.0, $byCategory[$this->food->id]['usage_rate']);
        $this->assertEquals('warning', $byCategory[$this->food->id]['alert_level']);
        $this->assertEquals(70, $byCategory[$this->transport->id]['alert_threshold']);
        $this->assertEquals(100.0, $byCategory[$this->transport->id]['usage_rate']);
        $this->assertEquals('danger', $byCategory[$this->transport->id]['alert_level']);
    }

    public function test_budget_summary_uses_default_80_alert_threshold_when_omitted(): void
    {
        Budget::factory()->for($this->user, 'user')->for($this->food, 'expenseCategory')->create([
            'month' => '2026-02-01',
            'amount' => 1000,
        ]);

        Expense::factory()->for($this->user, 'user')->for($this->food, 'expenseCategory')->create([
            'spent_on' => Carbon::parse('2026-02-05'),
            'amount' => 750,
        ]);

        $res = $this->getJson('/api/reports/budget-summary?month=2026-02');
        $res->assertOk();

        $row = collect($res->json('data.by_category'))->firstWhere('category_id', $this->food->id);
        $this->assertEquals(80, $row['alert_threshold']);
        $this->assertEquals(75.0, $row['usage_rate']);
        $this->assertEquals('normal', $row['alert_level']);
    }

    public function test_budget_summary_includes_spent_category_without_budget(): void
    {
        Expense::factory()->for($this->user, 'user')->for($this->food, 'expenseCategory')->create([
            'spent_on' => Carbon::parse('2026-02-05'),
            'amount' => 1600,
        ]);

        $res = $this->getJson('/api/reports/budget-summary?month=2026-02');
        $res->assertOk();

        $row = collect($res->json('data.by_category'))->firstWhere('category_id', $this->food->id);
        $this->assertNull($row['budget_amount']);
        $this->assertNull($row['alert_threshold']);
        $this->assertEquals(1600, $row['spent_amount']);
        $this->assertNull($row['remaining_amount']);
        $this->assertNull($row['usage_rate']);
        $this->assertEquals('normal', $row['alert_level']);
    }

    public function test_budget_summary_ignores_other_users_budget_for_same_category(): void
    {
        $otherUser = User::factory()->create();

        Budget::factory()->for($otherUser, 'user')->for($this->food, 'expenseCategory')->create([
            'month' => '2026-02-01',
            'amount' => 100,
        ]);

        Expense::factory()->for($this->user, 'user')->for($this->food, 'expenseCategory')->create([
            'spent_on' => Carbon::parse('2026-02-05'),
            'amount' => 1600,
        ]);

        $res = $this->getJson('/api/reports/budget-summary?month=2026-02');
        $res->assertOk();

        $row = collect($res->json('data.by_category'))->firstWhere('category_id', $this->food->id);
        $this->assertNull($row['budget_amount']);
        $this->assertEquals(1600, $row['spent_amount']);
        $this->assertEquals('normal', $row['alert_level']);
    }
}
