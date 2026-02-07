<?php

namespace App\Console\Commands;

use App\Models\OutboxMessage;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class OutboxEnqueue extends Command
{
    protected $signature = 'outbox:enqueue {event_type} {--payload=}';
    protected $description = 'Enqueue an outbox message.';

    public function handle(): int
    {
        $eventType = (string) $this->argument('event_type');
        $payloadOption = $this->option('payload');

        if ($payloadOption === null || $payloadOption === '') {
            $payload = [
                'hello' => 'world',
                'ts' => now()->toIso8601String(),
            ];
        } else {
            $payload = json_decode($payloadOption, true);
            if (! is_array($payload)) {
                $this->error('Invalid JSON payload.');
                return self::FAILURE;
            }
        }

        $message = DB::transaction(function () use ($eventType, $payload) {
            return OutboxMessage::create([
                'event_type' => $eventType,
                'payload' => $payload,
                'status' => OutboxMessage::STATUS_PENDING,
                'attempts' => 0,
            ]);
        });

        $this->info(sprintf('Enqueued outbox message: %s', $message->id));

        return self::SUCCESS;
    }
}
