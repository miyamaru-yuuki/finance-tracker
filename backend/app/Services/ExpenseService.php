<?php

namespace App\Services;

use App\Events\ExpenseDeleted;
use App\Events\ExpenseUpdated;
use App\Models\AuditLog;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\User;
use App\Support\RequestContext;
use Illuminate\Support\Facades\DB;

class ExpenseService
{
    public function submitExpense(Expense $expense, int $expectedVersion, User $actor): array
    {
        return $this->transitionExpense(
            expense: $expense,
            expectedVersion: $expectedVersion,
            actor: $actor,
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

    public function approveExpense(Expense $expense, int $expectedVersion, User $actor): array
    {
        return $this->transitionExpense(
            expense: $expense,
            expectedVersion: $expectedVersion,
            actor: $actor,
            fromStatuses: [Expense::STATUS_SUBMITTED],
            updates: [
                'status' => Expense::STATUS_APPROVED,
                'decided_at' => now(),
                'decided_by' => $actor->id,
                'rejection_reason' => null,
            ],
        );
    }

    public function rejectExpense(Expense $expense, int $expectedVersion, User $actor, ?string $reason): array
    {
        return $this->transitionExpense(
            expense: $expense,
            expectedVersion: $expectedVersion,
            actor: $actor,
            fromStatuses: [Expense::STATUS_SUBMITTED],
            updates: [
                'status' => Expense::STATUS_REJECTED,
                'decided_at' => now(),
                'decided_by' => $actor->id,
                'rejection_reason' => $reason,
            ],
        );
    }

    public function updateExpense(Expense $expense, array $data, User $actor, RequestContext $context): array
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

        return DB::transaction(function () use ($expense, $actor, $context, $updates, $expectedVersion, $before): array {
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
                context: $context,
                before: $before,
                after: $after,
            );

            event(new ExpenseUpdated(
                actorId: $actor->id,
                expenseId: $expense->id,
                before: $before,
                after: $after,
                occurredAt: now(),
                requestId: $context->requestId,
            ));

            return [
                'conflict' => false,
                'expense' => $expense,
                'current_lock_version' => null,
            ];
        });
    }

    public function deleteExpense(Expense $expense, User $actor, RequestContext $context): void
    {
        $before = $this->snapshot($expense);

        DB::transaction(function () use ($expense, $actor, $context, $before): void {
            $expense->delete();

            $this->writeAuditLog(
                action: 'expense.deleted',
                expense: $expense,
                actor: $actor,
                context: $context,
                before: $before,
                after: null,
            );

            event(new ExpenseDeleted(
                actorId: $actor->id,
                expenseId: $expense->id,
                before: $before,
                after: null,
                occurredAt: now(),
                requestId: $context->requestId,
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
        return AuditLog::sanitizePayload($expense->getAttributes());
    }

    private function writeAuditLog(
        string $action,
        Expense $expense,
        User $actor,
        RequestContext $context,
        ?array $before,
        ?array $after,
    ): void {
        AuditLog::create([
            'actor_id' => $actor->id,
            'action' => $action,
            'target_type' => class_basename($expense),
            'target_id' => $expense->id,
            'request_id' => $context->requestId,
            'ip' => $context->ip,
            'user_agent' => $context->userAgent,
            'before' => $before,
            'after' => $after,
        ]);
    }

    private function transitionExpense(
        Expense $expense,
        int $expectedVersion,
        User $actor,
        array $fromStatuses,
        array $updates,
    ): array {
        $updates['lock_version'] = $expectedVersion + 1;

        return DB::transaction(function () use ($expense, $expectedVersion, $fromStatuses, $updates): array {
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

            return [
                'conflict' => false,
                'expense' => $expense,
                'current_lock_version' => null,
            ];
        });
    }
}
