<?php

namespace App\Services;

use App\Models\Budget;
use App\Models\Expense;
use App\Models\OutboxMessage;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

class BudgetAlertService
{
    public const EVENT_TYPE = 'BudgetAlertMail';

    /**
     * @return array{month: string, checked: int, enqueued: int, skipped: int}
     */
    public function enqueueAlertsForMonth(string $month): array
    {
        $monthDate = "{$month}-01";
        $start = CarbonImmutable::createFromFormat('Y-m-d', $monthDate, config('app.timezone'))->startOfMonth();
        $end = $start->endOfMonth();

        $budgets = Budget::query()
            ->where('month', $monthDate)
            ->with(['expenseCategory', 'user'])
            ->get();

        if ($budgets->isEmpty()) {
            return ['month' => $month, 'checked' => 0, 'enqueued' => 0, 'skipped' => 0];
        }

        $checked = 0;
        $enqueued = 0;
        $skipped = 0;

        DB::transaction(function () use ($budgets, $start, $end, $month, &$checked, &$enqueued, &$skipped): void {
            foreach ($budgets as $budget) {
                $checked++;
                $spentAmount = $this->spentAmountForBudget($budget, $start, $end);
                $budgetAmount = (int) $budget->amount;
                $usageRate = $budgetAmount > 0 ? round(($spentAmount / $budgetAmount) * 100, 1) : null;
                $alertLevel = $this->alertLevel($usageRate, (int) $budget->alert_threshold);

                if ($alertLevel === 'normal') {
                    continue;
                }

                if ($this->notificationExists($month, (int) $budget->user_id, (int) $budget->expense_category_id, $alertLevel)) {
                    $skipped++;

                    continue;
                }

                OutboxMessage::create([
                    'event_type' => self::EVENT_TYPE,
                    'payload' => [
                        'month' => $month,
                        'household_id' => $budget->household_id,
                        'user_id' => (int) $budget->user_id,
                        'user_name' => $budget->user?->name,
                        'user_email' => $budget->user?->email,
                        'expense_category_id' => (int) $budget->expense_category_id,
                        'category_name' => $budget->expenseCategory?->name,
                        'budget_amount' => $budgetAmount,
                        'spent_amount' => $spentAmount,
                        'remaining_amount' => $budgetAmount - $spentAmount,
                        'usage_rate' => $usageRate,
                        'alert_level' => $alertLevel,
                        'alert_threshold' => (int) $budget->alert_threshold,
                        'occurred_at' => now()->toIso8601String(),
                    ],
                    'status' => OutboxMessage::STATUS_PENDING,
                    'attempts' => 0,
                ]);

                $enqueued++;
            }
        });

        return ['month' => $month, 'checked' => $checked, 'enqueued' => $enqueued, 'skipped' => $skipped];
    }

    public function alertLevel(?float $usageRate, int $alertThreshold = 80): string
    {
        if ($usageRate === null || $usageRate < $alertThreshold) {
            return 'normal';
        }

        if ($usageRate < 100) {
            return 'warning';
        }

        return 'danger';
    }

    private function notificationExists(string $month, int $userId, int $categoryId, string $alertLevel): bool
    {
        return OutboxMessage::query()
            ->where('event_type', self::EVENT_TYPE)
            ->whereIn('status', [
                OutboxMessage::STATUS_PENDING,
                OutboxMessage::STATUS_PROCESSING,
                OutboxMessage::STATUS_SENT,
            ])
            ->where('payload->month', $month)
            ->where('payload->user_id', $userId)
            ->where('payload->expense_category_id', $categoryId)
            ->where('payload->alert_level', $alertLevel)
            ->exists();
    }

    private function spentAmountForBudget(Budget $budget, CarbonImmutable $start, CarbonImmutable $end): int
    {
        return (int) Expense::query()
            ->where('expense_category_id', $budget->expense_category_id)
            ->whereBetween('spent_on', [$start->toDateString(), $end->toDateString()])
            ->when(
                $budget->household_id !== null,
                fn ($query) => $query->where('household_id', $budget->household_id),
                fn ($query) => $query->where('user_id', $budget->user_id)->whereNull('household_id')
            )
            ->sum('amount');
    }
}
