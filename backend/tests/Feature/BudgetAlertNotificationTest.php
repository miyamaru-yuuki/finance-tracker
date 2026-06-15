<?php

namespace Tests\Feature;

use App\Mail\BudgetAlertMail;
use App\Models\Budget;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\OutboxMessage;
use App\Models\User;
use App\Services\BudgetAlertService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Mail;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class BudgetAlertNotificationTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private ExpenseCategory $category;

    protected function setUp(): void
    {
        parent::setUp();

        $this->user = User::factory()->create([
            'name' => 'Demo User',
            'email' => 'demo@example.com',
        ]);
        $this->category = ExpenseCategory::factory()->for($this->user, 'user')->create([
            'name' => 'Food',
            'slug' => 'food',
        ]);

        Sanctum::actingAs($this->user);
    }

    public function test_check_alerts_enqueues_warning_and_danger_notifications_once_per_month_category_user_and_level(): void
    {
        Budget::factory()->for($this->user, 'user')->for($this->category, 'expenseCategory')->create([
            'month' => '2026-06-01',
            'amount' => 1000,
        ]);
        Expense::factory()->for($this->user, 'user')->for($this->category, 'expenseCategory')->create([
            'spent_on' => Carbon::parse('2026-06-03'),
            'amount' => 850,
        ]);

        $first = app(BudgetAlertService::class)->enqueueAlertsForMonth('2026-06');
        $second = app(BudgetAlertService::class)->enqueueAlertsForMonth('2026-06');

        $this->assertSame(1, $first['enqueued']);
        $this->assertSame(0, $second['enqueued']);
        $this->assertSame(1, $second['skipped']);

        $this->assertDatabaseHas('outbox_messages', [
            'event_type' => BudgetAlertService::EVENT_TYPE,
            'status' => OutboxMessage::STATUS_PENDING,
        ]);

        $message = OutboxMessage::query()->where('event_type', BudgetAlertService::EVENT_TYPE)->firstOrFail();
        $this->assertSame('2026-06', $message->payload['month']);
        $this->assertSame($this->user->id, $message->payload['user_id']);
        $this->assertSame($this->category->id, $message->payload['expense_category_id']);
        $this->assertSame('warning', $message->payload['alert_level']);
        $this->assertSame(80, $message->payload['alert_threshold']);
        $this->assertEquals(85.0, $message->payload['usage_rate']);
    }

    public function test_check_alerts_uses_custom_alert_threshold_for_warning_and_danger_notifications(): void
    {
        Budget::factory()->for($this->user, 'user')->for($this->category, 'expenseCategory')->create([
            'month' => '2026-06-01',
            'amount' => 1000,
            'alert_threshold' => 70,
        ]);
        Expense::factory()->for($this->user, 'user')->for($this->category, 'expenseCategory')->create([
            'spent_on' => Carbon::parse('2026-06-03'),
            'amount' => 700,
        ]);

        $warning = app(BudgetAlertService::class)->enqueueAlertsForMonth('2026-06');

        $this->assertSame(1, $warning['enqueued']);
        $warningMessage = OutboxMessage::query()
            ->where('event_type', BudgetAlertService::EVENT_TYPE)
            ->where('payload->alert_level', 'warning')
            ->firstOrFail();
        $this->assertSame(70, $warningMessage->payload['alert_threshold']);
        $this->assertEquals(70.0, $warningMessage->payload['usage_rate']);

        Expense::factory()->for($this->user, 'user')->for($this->category, 'expenseCategory')->create([
            'spent_on' => Carbon::parse('2026-06-04'),
            'amount' => 300,
        ]);

        $danger = app(BudgetAlertService::class)->enqueueAlertsForMonth('2026-06');

        $this->assertSame(1, $danger['enqueued']);
        $dangerMessage = OutboxMessage::query()
            ->where('event_type', BudgetAlertService::EVENT_TYPE)
            ->where('payload->alert_level', 'danger')
            ->firstOrFail();
        $this->assertSame(70, $dangerMessage->payload['alert_threshold']);
        $this->assertEquals(100.0, $dangerMessage->payload['usage_rate']);
    }

    public function test_check_alerts_uses_default_80_alert_threshold_when_omitted(): void
    {
        Budget::factory()->for($this->user, 'user')->for($this->category, 'expenseCategory')->create([
            'month' => '2026-06-01',
            'amount' => 1000,
        ]);
        Expense::factory()->for($this->user, 'user')->for($this->category, 'expenseCategory')->create([
            'spent_on' => Carbon::parse('2026-06-03'),
            'amount' => 750,
        ]);

        $result = app(BudgetAlertService::class)->enqueueAlertsForMonth('2026-06');

        $this->assertSame(0, $result['enqueued']);
        $this->assertSame(0, OutboxMessage::query()->where('event_type', BudgetAlertService::EVENT_TYPE)->count());
    }

    public function test_check_alerts_enqueues_danger_after_warning_when_usage_crosses_100_percent(): void
    {
        Budget::factory()->for($this->user, 'user')->for($this->category, 'expenseCategory')->create([
            'month' => '2026-06-01',
            'amount' => 1000,
        ]);
        Expense::factory()->for($this->user, 'user')->for($this->category, 'expenseCategory')->create([
            'spent_on' => Carbon::parse('2026-06-03'),
            'amount' => 850,
        ]);

        app(BudgetAlertService::class)->enqueueAlertsForMonth('2026-06');

        Expense::factory()->for($this->user, 'user')->for($this->category, 'expenseCategory')->create([
            'spent_on' => Carbon::parse('2026-06-04'),
            'amount' => 200,
        ]);

        $result = app(BudgetAlertService::class)->enqueueAlertsForMonth('2026-06');

        $this->assertSame(1, $result['enqueued']);
        $this->assertSame(2, OutboxMessage::query()->where('event_type', BudgetAlertService::EVENT_TYPE)->count());
        $this->assertTrue(
            OutboxMessage::query()
                ->where('event_type', BudgetAlertService::EVENT_TYPE)
                ->where('payload->alert_level', 'danger')
                ->exists()
        );
    }

    public function test_check_alerts_uses_each_users_budget_for_shared_category(): void
    {
        $fixedCategory = ExpenseCategory::factory()->fixed()->create([
            'name' => 'Shared Food',
            'slug' => 'shared_food',
        ]);
        $otherUser = User::factory()->create([
            'name' => 'Other User',
            'email' => 'other@example.com',
        ]);

        Budget::factory()->for($this->user, 'user')->for($fixedCategory, 'expenseCategory')->create([
            'month' => '2026-06-01',
            'amount' => 1000,
        ]);
        Budget::factory()->for($otherUser, 'user')->for($fixedCategory, 'expenseCategory')->create([
            'month' => '2026-06-01',
            'amount' => 2000,
        ]);
        Expense::factory()->for($this->user, 'user')->for($fixedCategory, 'expenseCategory')->create([
            'spent_on' => Carbon::parse('2026-06-03'),
            'amount' => 900,
        ]);
        Expense::factory()->for($otherUser, 'user')->for($fixedCategory, 'expenseCategory')->create([
            'spent_on' => Carbon::parse('2026-06-03'),
            'amount' => 900,
        ]);

        $result = app(BudgetAlertService::class)->enqueueAlertsForMonth('2026-06');

        $this->assertSame(1, $result['enqueued']);
        $this->assertDatabaseHas('outbox_messages', [
            'event_type' => BudgetAlertService::EVENT_TYPE,
            'status' => OutboxMessage::STATUS_PENDING,
        ]);
        $message = OutboxMessage::query()->where('event_type', BudgetAlertService::EVENT_TYPE)->firstOrFail();
        $this->assertSame($this->user->id, $message->payload['user_id']);
        $this->assertSame(1000, $message->payload['budget_amount']);
        $this->assertEquals(90.0, $message->payload['usage_rate']);
    }

    public function test_budget_alert_mail_dispatches_pending_outbox_message(): void
    {
        config(['expense.notify_to' => 'notify@example.com']);
        Mail::fake();

        $message = OutboxMessage::create([
            'event_type' => BudgetAlertService::EVENT_TYPE,
            'payload' => [
                'month' => '2026-06',
                'user_id' => $this->user->id,
                'user_name' => $this->user->name,
                'user_email' => $this->user->email,
                'expense_category_id' => $this->category->id,
                'category_name' => $this->category->name,
                'budget_amount' => 1000,
                'spent_amount' => 1200,
                'remaining_amount' => -200,
                'usage_rate' => 120.0,
                'alert_level' => 'danger',
                'alert_threshold' => 80,
            ],
            'status' => OutboxMessage::STATUS_PENDING,
            'attempts' => 0,
        ]);

        $this->artisan('outbox:dispatch-budget-alert-mail')
            ->assertExitCode(0);

        $message->refresh();
        $this->assertSame(OutboxMessage::STATUS_SENT, $message->status);
        $this->assertNotNull($message->sent_at);

        Mail::assertSent(BudgetAlertMail::class, function (BudgetAlertMail $mail): bool {
            return $mail->hasTo('notify@example.com')
                && $mail->payload['alert_level'] === 'danger'
                && $mail->payload['month'] === '2026-06';
        });
    }
}
