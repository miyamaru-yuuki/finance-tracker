<?php

namespace App\Console\Commands;

use App\Models\OutboxMessage;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

class OutboxDispatch extends Command
{
    protected $signature = 'outbox:dispatch {--limit=20} {--dry-run}';
    protected $description = 'Dispatch pending outbox messages.';

    public function handle(): int
    {
        $limit = (int) $this->option('limit');
        $dryRun = (bool) $this->option('dry-run');
        $now = now();
        $lockedBy = sprintf('%s:%s', gethostname() ?: 'unknown', getmypid());
        $webhookUrl = config('services.outbox.webhook_url', env('OUTBOX_WEBHOOK_URL'));

        if (! $webhookUrl) {
            $this->error('OUTBOX_WEBHOOK_URL is not configured.');
            return self::FAILURE;
        }

        if ($dryRun) {
            $count = OutboxMessage::query()
                ->where('status', OutboxMessage::STATUS_PENDING)
                ->where(function ($query) use ($now) {
                    $query->whereNull('available_at')
                        ->orWhere('available_at', '<=', $now);
                })
                ->limit($limit)
                ->count();

            $this->info(sprintf('Dry run: %d messages would be dispatched.', $count));
            return self::SUCCESS;
        }

        $messages = DB::transaction(function () use ($limit, $now, $lockedBy) {
            $query = OutboxMessage::query()
                ->where('status', OutboxMessage::STATUS_PENDING)
                ->where(function ($query) use ($now) {
                    $query->whereNull('available_at')
                        ->orWhere('available_at', '<=', $now);
                })
                ->orderBy('available_at')
                ->limit($limit)
                ->lockForUpdate();

            // skipLocked() is not available on some drivers / Laravel builds.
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
            $this->info('No pending outbox messages to dispatch.');
            return self::SUCCESS;
        }

        foreach ($messages as $message) {
            $this->dispatchMessage($message, $webhookUrl);
        }

        return self::SUCCESS;
    }

    private function dispatchMessage(OutboxMessage $message, string $webhookUrl): void
    {
        Log::info('Outbox dispatch started.', [
            'outbox_id' => $message->id,
            'event_type' => $message->event_type,
            'attempts' => $message->attempts,
        ]);

        $payload = array_merge(
            ['event_type' => $message->event_type],
            $message->payload ?? []
        );

        try {
            $response = Http::timeout(5)
                ->withHeaders(['Idempotency-Key' => $message->id])
                ->post($webhookUrl, $payload);

            if ($response->successful()) {
                Log::info('Outbox dispatch succeeded.', [
                    'outbox_id' => $message->id,
                    'status' => $response->status(),
                    'body' => $response->body(),
                ]);

                $message->status = OutboxMessage::STATUS_SENT;
                $message->sent_at = now();
                $message->available_at = null;
                $message->locked_at = null;
                $message->locked_by = null;
                $message->last_error = null;
                $message->save();

                return;
            }

            $this->handleFailure(
                $message,
                sprintf('HTTP %s: %s', $response->status(), $response->body()),
                $response->status(),
                $response->body()
            );
        } catch (Throwable $e) {
            $this->handleFailure($message, $e->getMessage(), null, null);
        }
    }

    private function handleFailure(
        OutboxMessage $message,
        string $error,
        ?int $status,
        ?string $body
    ): void {
        $attempts = $message->attempts + 1;
        $delaySeconds = min(300, 2 ** $attempts);

        Log::error('Outbox dispatch failed.', [
            'outbox_id' => $message->id,
            'status' => $status,
            'body' => $body,
            'error' => $error,
            'attempts' => $attempts,
            'available_at' => now()->addSeconds($delaySeconds)->toIso8601String(),
        ]);

        $message->status = OutboxMessage::STATUS_PENDING;
        $message->attempts = $attempts;
        $message->available_at = now()->addSeconds($delaySeconds);
        $message->last_error = $error;
        $message->sent_at = null;
        $message->locked_at = null;
        $message->locked_by = null;
        $message->save();
    }
}
