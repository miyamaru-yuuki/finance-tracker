<?php

namespace App\Console\Commands;

use App\Mail\BudgetAlertMail;
use App\Models\OutboxMessage;
use App\Services\BudgetAlertService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Throwable;

class OutboxDispatchBudgetAlertMail extends Command
{
    protected $signature = 'outbox:dispatch-budget-alert-mail {--limit=20} {--dry-run}';

    protected $description = 'Dispatch pending BudgetAlertMail outbox messages.';

    public function handle(): int
    {
        $limit = (int) $this->option('limit');
        $dryRun = (bool) $this->option('dry-run');
        $now = now();
        $lockedBy = sprintf('%s:%s', gethostname() ?: 'unknown', getmypid());
        $notifyTo = config('expense.notify_to');

        if (! $dryRun && ! $notifyTo) {
            $this->error('EXPENSE_NOTIFY_TO is not configured.');

            return self::FAILURE;
        }

        if ($dryRun) {
            $count = $this->baseQuery($now)
                ->limit($limit)
                ->count();

            $this->info(sprintf('Dry run: %d budget alert messages would be dispatched.', $count));

            return self::SUCCESS;
        }

        $messages = DB::transaction(function () use ($limit, $now, $lockedBy) {
            $query = $this->baseQuery($now)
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
            $this->info('No pending budget alert mail messages to dispatch.');

            return self::SUCCESS;
        }

        foreach ($messages as $message) {
            $this->dispatchMessage($message, $notifyTo);
        }

        return self::SUCCESS;
    }

    private function baseQuery($now)
    {
        return OutboxMessage::query()
            ->where('event_type', BudgetAlertService::EVENT_TYPE)
            ->where('status', OutboxMessage::STATUS_PENDING)
            ->where(function ($query) use ($now): void {
                $query->whereNull('available_at')
                    ->orWhere('available_at', '<=', $now);
            });
    }

    private function dispatchMessage(OutboxMessage $message, string $notifyTo): void
    {
        Log::info('Budget alert mail dispatch started.', [
            'outbox_id' => $message->id,
            'month' => $message->payload['month'] ?? null,
            'user_id' => $message->payload['user_id'] ?? null,
            'expense_category_id' => $message->payload['expense_category_id'] ?? null,
            'alert_level' => $message->payload['alert_level'] ?? null,
            'attempts' => $message->attempts,
        ]);

        try {
            Mail::to($notifyTo)->send(new BudgetAlertMail($message->payload ?? []));

            Log::info('Budget alert mail dispatch succeeded.', [
                'outbox_id' => $message->id,
            ]);

            $message->status = OutboxMessage::STATUS_SENT;
            $message->sent_at = now();
            $message->available_at = null;
            $message->last_error = null;
            $message->locked_at = null;
            $message->locked_by = null;
            $message->save();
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

        Log::error('Budget alert mail dispatch failed.', [
            'outbox_id' => $message->id,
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
