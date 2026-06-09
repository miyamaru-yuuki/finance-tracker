<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class BudgetAlertMail extends Mailable
{
    use Queueable;
    use SerializesModels;

    public function __construct(
        public readonly array $payload,
    ) {}

    public function envelope(): Envelope
    {
        $level = $this->payload['alert_level'] ?? 'warning';
        $category = $this->payload['category_name'] ?? 'カテゴリ';
        $month = $this->payload['month'] ?? '';

        return new Envelope(
            subject: sprintf('予算アラート [%s] %s %s', $level, $month, $category),
        );
    }

    public function content(): Content
    {
        return new Content(
            text: 'emails.budget_alert',
            with: [
                'payload' => $this->payload,
            ],
        );
    }
}
