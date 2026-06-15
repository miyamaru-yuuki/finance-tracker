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

        $budgetsByCategory = Budget::query()
            ->where('month', $monthDate)
            ->with('expenseCategory')
            ->get()
            ->keyBy(fn (Budget $budget): string => $this->budgetKey((int) $budget->user_id, (int) $budget->expense_category_id));

        if ($budgetsByCategory->isEmpty()) {
            return ['month' => $month, 'checked' => 0, 'enqueued' => 0, 'skipped' => 0];
        }

        $budgetCategoryIds = $budgetsByCategory
            ->values()
            ->pluck('expense_category_id')
            ->unique()
            ->values();

        $spentRows = Expense::query()
            ->join('expense_categories', 'expenses.expense_category_id', '=', 'expense_categories.id')
            ->join('users', 'expenses.user_id', '=', 'users.id')
            ->whereBetween('expenses.spent_on', [$start->toDateString(), $end->toDateString()])
            ->whereIn('expenses.expense_category_id', $budgetCategoryIds)
            ->selectRaw('
                expenses.user_id,
                users.name as user_name,
                users.email as user_email,
                expenses.expense_category_id,
                expense_categories.name as category_name,
                COALESCE(SUM(expenses.amount), 0) as spent_amount
            ')
            ->groupBy(
                'expenses.user_id',
                'users.name',
                'users.email',
                'expenses.expense_category_id',
                'expense_categories.name'
            )
            ->get();

        $checked = 0;
        $enqueued = 0;
        $skipped = 0;

        DB::transaction(function () use ($spentRows, $budgetsByCategory, $month, &$checked, &$enqueued, &$skipped): void {
            foreach ($spentRows as $row) {
                $budget = $budgetsByCategory->get($this->budgetKey((int) $row->user_id, (int) $row->expense_category_id));
                if (! $budget) {
                    continue;
                }

                $checked++;
                $spentAmount = (int) $row->spent_amount;
                $budgetAmount = (int) $budget->amount;
                $usageRate = $budgetAmount > 0 ? round(($spentAmount / $budgetAmount) * 100, 1) : null;
                $alertLevel = $this->alertLevel($usageRate, (int) $budget->alert_threshold);

                if ($alertLevel === 'normal') {
                    continue;
                }

                if ($this->notificationExists($month, (int) $row->user_id, (int) $row->expense_category_id, $alertLevel)) {
                    $skipped++;

                    continue;
                }

                OutboxMessage::create([
                    'event_type' => self::EVENT_TYPE,
                    'payload' => [
                        'month' => $month,
                        'user_id' => (int) $row->user_id,
                        'user_name' => $row->user_name,
                        'user_email' => $row->user_email,
                        'expense_category_id' => (int) $row->expense_category_id,
                        'category_name' => $row->category_name,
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

    private function budgetKey(int $userId, int $categoryId): string
    {
        return "{$userId}:{$categoryId}";
    }
}
