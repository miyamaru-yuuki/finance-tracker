<?php

namespace App\Console\Commands;

use App\Mail\ExpenseCreatedMail;
use App\Models\OutboxMessage;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Throwable;

class OutboxDispatchExpenseMail extends Command
{
    protected $signature = 'outbox:dispatch-expense-mail {--limit=20} {--dry-run} {--only-expense-id=}';
    protected $description = 'Dispatch pending ExpenseCreatedMail outbox messages.';

    public function handle(): int
    {
        $limit = (int) $this->option('limit');
        $dryRun = (bool) $this->option('dry-run');
        $onlyExpenseId = $this->option('only-expense-id');
        $now = now();
        $lockedBy = sprintf('%s:%s', gethostname() ?: 'unknown', getmypid());
        $notifyTo = config('expense.notify_to');

        if (! $dryRun && ! $notifyTo) {
            $this->error('EXPENSE_NOTIFY_TO is not configured.');
            return self::FAILURE;
        }

        if ($dryRun) {
            $count = $this->baseQuery($now, $onlyExpenseId)
                ->limit($limit)
                ->count();

            $this->info(sprintf('Dry run: %d messages would be dispatched.', $count));
            return self::SUCCESS;
        }

        $messages = DB::transaction(function () use ($limit, $now, $lockedBy, $onlyExpenseId) {
            $query = $this->baseQuery($now, $onlyExpenseId)
                ->orderBy('available_at')
                ->limit($limit)
                ->lockForUpdate();

            if (method_exists($query->getQuery(), 'skipLocked')) {
                $query->getQuery()->skipLocked();
            }

            $messages = $query->get();

            foreach ($messages as $message) {
                $message->status = OutboxMessage::STATUS_PROCESSING;
                $message->locked_at = $now;
                $message->locked_by = $lockedBy;
                $message->save();
            }

            return $messages;
        });

        if ($messages->isEmpty()) {
            $this->info('No pending expense mail messages to dispatch.');
            return self::SUCCESS;
        }

        foreach ($messages as $message) {
            $this->dispatchMessage($message, $notifyTo);
        }

        return self::SUCCESS;
    }

    private function baseQuery($now, ?string $onlyExpenseId)
    {
        $query = OutboxMessage::query()
            ->where('event_type', 'ExpenseCreatedMail')
            ->where('status', OutboxMessage::STATUS_PENDING)
            ->where(function ($query) use ($now) {
                $query->whereNull('available_at')
                    ->orWhere('available_at', '<=', $now);
            });

        if ($onlyExpenseId !== null && $onlyExpenseId !== '') {
            $query->where('payload->expense_id', $onlyExpenseId);
        }

        return $query;
    }

    private function dispatchMessage(OutboxMessage $message, string $notifyTo): void
    {
        Log::info('Expense mail dispatch started.', [
            'outbox_id' => $message->id,
            'expense_id' => $message->payload['expense_id'] ?? null,
            'attempts' => $message->attempts,
        ]);

        try {
            Mail::to($notifyTo)->send(new ExpenseCreatedMail($message->payload ?? []));

            Log::info('Expense mail dispatch succeeded.', [
                'outbox_id' => $message->id,
                'expense_id' => $message->payload['expense_id'] ?? null,
            ]);

            $message->status = OutboxMessage::STATUS_SENT;
            $message->sent_at = now();
            $message->available_at = null;
            $message->last_error = null;
            $message->locked_at = null;
            $message->locked_by = null;
            $message->save();

            return;
        } catch (Throwable $e) {
            $this->handleFailure($message, $e);
        }
    }

    private function handleFailure(OutboxMessage $message, Throwable $e): void
    {
        $attempts = $message->attempts + 1;
        $delaySeconds = min(300, 2 ** $attempts);
        $jitter = random_int(-20, 20) / 100;
        $delaySeconds = max(1, (int) round($delaySeconds * (1 + $jitter)));

        Log::error('Expense mail dispatch failed.', [
            'outbox_id' => $message->id,
            'expense_id' => $message->payload['expense_id'] ?? null,
            'error' => $e->getMessage(),
            'trace' => $e->getTraceAsString(),
            'attempts' => $attempts,
            'available_at' => now()->addSeconds($delaySeconds)->toIso8601String(),
        ]);

        $message->status = OutboxMessage::STATUS_PENDING;
        $message->attempts = $attempts;
        $message->available_at = now()->addSeconds($delaySeconds);
        $message->last_error = $e->getMessage();
        $message->sent_at = null;
        $message->locked_at = null;
        $message->locked_by = null;
        $message->save();
    }
}
