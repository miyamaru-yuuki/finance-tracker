<?php

namespace App\Events;

use Illuminate\Support\Carbon;

class ExpenseDeleted
{
    public function __construct(
        public readonly int $actorId,
        public readonly int $expenseId,
        public readonly array $before,
        public readonly ?array $after,
        public readonly Carbon $occurredAt,
        public readonly ?string $requestId,
    ) {
    }

    public function toPayload(): array
    {
        return [
            'actor_id' => $this->actorId,
            'expense_id' => $this->expenseId,
            'before' => $this->before,
            'after' => $this->after,
            'request_id' => $this->requestId,
            'occurred_at' => $this->occurredAt->toIso8601String(),
        ];
    }
}
