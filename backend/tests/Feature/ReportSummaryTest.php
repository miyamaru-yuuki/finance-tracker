<?php

namespace Tests\Feature;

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
}
