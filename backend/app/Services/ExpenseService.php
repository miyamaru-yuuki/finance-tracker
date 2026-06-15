<?php

namespace App\Services;

use App\Events\ExpenseDeleted;
use App\Events\ExpenseUpdated;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ExpenseService
{
    public function __construct(private readonly AuditLogService $auditLogService)
    {
    }

    public function submitExpense(Expense $expense, int $expectedVersion, User $actor, Request $request): array
    {
        return $this->transitionExpense(
            action: 'expense.submitted',
            expense: $expense,
            expectedVersion: $expectedVersion,
            actor: $actor,
            request: $request,
            fromStatuses: [Expense::STATUS_DRAFT, Expense::STATUS_REJECTED],
            updates: [
                'status' => Expense::STATUS_SUBMITTED,
                'submitted_at' => now(),
                'decided_at' => null,
                'decided_by' => null,
                'rejection_reason' => null,
            ],
        );
    }

    public function approveExpense(Expense $expense, int $expectedVersion, User $actor, Request $request): array
    {
        return $this->transitionExpense(
            action: 'expense.approved',
            expense: $expense,
            expectedVersion: $expectedVersion,
            actor: $actor,
            request: $request,
            fromStatuses: [Expense::STATUS_SUBMITTED],
            updates: [
                'status' => Expense::STATUS_APPROVED,
                'decided_at' => now(),
                'decided_by' => $actor->id,
                'rejection_reason' => null,
            ],
        );
    }

    public function rejectExpense(Expense $expense, int $expectedVersion, User $actor, Request $request, ?string $reason): array
    {
        return $this->transitionExpense(
            action: 'expense.rejected',
            expense: $expense,
            expectedVersion: $expectedVersion,
            actor: $actor,
            request: $request,
            fromStatuses: [Expense::STATUS_SUBMITTED],
            updates: [
                'status' => Expense::STATUS_REJECTED,
                'decided_at' => now(),
                'decided_by' => $actor->id,
                'rejection_reason' => $reason,
            ],
        );
    }

    public function updateExpense(Expense $expense, array $data, User $actor, Request $request): array
    {
        $expectedVersion = (int) $data['lock_version'];
        unset($data['lock_version']);

        $updates = $this->buildUpdates($data, $actor);

        if ($updates === []) {
            return [
                'conflict' => false,
                'expense' => $expense,
                'current_lock_version' => null,
            ];
        }

        $updates['lock_version'] = $expectedVersion + 1;
        $before = $this->snapshot($expense);

        return DB::transaction(function () use ($expense, $actor, $request, $updates, $expectedVersion, $before): array {
            $updated = Expense::query()
                ->whereKey($expense->id)
                ->where('user_id', $actor->id)
                ->where('lock_version', $expectedVersion)
                ->update($updates);

            if ($updated === 0) {
                $currentVersion = Expense::query()
                    ->whereKey($expense->id)
                    ->value('lock_version');

                return [
                    'conflict' => true,
                    'expense' => $expense,
                    'current_lock_version' => $currentVersion,
                ];
            }

            $expense->refresh();
            $after = $this->snapshot($expense);

            $this->writeAuditLog(
                action: 'expense.updated',
                expense: $expense,
                actor: $actor,
                request: $request,
                before: $before,
                after: $after,
            );

            event(new ExpenseUpdated(
                actorId: $actor->id,
                expenseId: $expense->id,
                before: $before,
                after: $after,
                occurredAt: now(),
                requestId: $request->header('X-Request-Id'),
            ));

            return [
                'conflict' => false,
                'expense' => $expense,
                'current_lock_version' => null,
            ];
        });
    }

    public function deleteExpense(Expense $expense, User $actor, Request $request): void
    {
        $before = $this->snapshot($expense);

        DB::transaction(function () use ($expense, $actor, $request, $before): void {
            $expense->delete();

            $this->writeAuditLog(
                action: 'expense.deleted',
                expense: $expense,
                actor: $actor,
                request: $request,
                before: $before,
                after: null,
            );

            event(new ExpenseDeleted(
                actorId: $actor->id,
                expenseId: $expense->id,
                before: $before,
                after: null,
                occurredAt: now(),
                requestId: $request->header('X-Request-Id'),
            ));
        });
    }

    private function buildUpdates(array $data, User $actor): array
    {
        $updates = [];

        if (array_key_exists('expense_category_id', $data)) {
            $category = ExpenseCategory::query()
                ->whereKey($data['expense_category_id'])
                ->visibleTo($actor)
                ->where('is_active', true)
                ->firstOrFail();

            $updates['expense_category_id'] = $data['expense_category_id'];
            $updates['category'] = $category->name;
        }

        if (array_key_exists('spent_at', $data)) {
            $updates['spent_on'] = $data['spent_at'];
        }

        if (array_key_exists('amount', $data)) {
            $updates['amount'] = $data['amount'];
        }

        if (array_key_exists('memo', $data)) {
            $updates['note'] = $data['memo'];
        }

        return $updates;
    }

    private function snapshot(Expense $expense): array
    {
        return $expense->getAttributes();
    }

    private function writeAuditLog(
        string $action,
        Expense $expense,
        User $actor,
        Request $request,
        ?array $before,
        ?array $after,
    ): void {
        $this->auditLogService->record(
            action: $action,
            actor: $actor,
            request: $request,
            target: $expense,
            before: $before,
            after: $after,
        );
    }

    private function transitionExpense(
        string $action,
        Expense $expense,
        int $expectedVersion,
        User $actor,
        Request $request,
        array $fromStatuses,
        array $updates,
    ): array {
        $updates['lock_version'] = $expectedVersion + 1;
        $before = $this->snapshot($expense);

        return DB::transaction(function () use ($action, $expense, $actor, $request, $expectedVersion, $fromStatuses, $updates, $before): array {
            $updated = Expense::query()
                ->whereKey($expense->id)
                ->where('user_id', $expense->user_id)
                ->where('lock_version', $expectedVersion)
                ->whereIn('status', $fromStatuses)
                ->update($updates);

            if ($updated === 0) {
                $currentVersion = Expense::query()
                    ->whereKey($expense->id)
                    ->value('lock_version');

                return [
                    'conflict' => true,
                    'expense' => $expense,
                    'current_lock_version' => $currentVersion,
                ];
            }

            $expense->refresh();
            $after = $this->snapshot($expense);

            $this->writeAuditLog(
                action: $action,
                expense: $expense,
                actor: $actor,
                request: $request,
                before: $before,
                after: $after,
            );

            return [
                'conflict' => false,
                'expense' => $expense,
                'current_lock_version' => null,
            ];
        });
    }
}
