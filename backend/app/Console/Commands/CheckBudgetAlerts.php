<?php

namespace App\Console\Commands;

use App\Services\BudgetAlertService;
use Illuminate\Console\Command;

class CheckBudgetAlerts extends Command
{
    protected $signature = 'budgets:check-alerts {--month=}';

    protected $description = 'Check monthly budget usage and enqueue alert mails.';

    public function handle(BudgetAlertService $service): int
    {
        $month = $this->option('month') ?: now()->format('Y-m');

        if (! $this->isValidMonth($month)) {
            $this->error('The --month option must be in YYYY-MM format.');

            return self::FAILURE;
        }

        $result = $service->enqueueAlertsForMonth($month);

        $this->info(sprintf(
            'Budget alerts checked for %s. checked=%d enqueued=%d skipped=%d',
            $result['month'],
            $result['checked'],
            $result['enqueued'],
            $result['skipped'],
        ));

        return self::SUCCESS;
    }

    private function isValidMonth(string $month): bool
    {
        if (! preg_match('/^\d{4}-\d{2}$/', $month)) {
            return false;
        }

        [$year, $monthNumber] = array_map('intval', explode('-', $month));

        return checkdate($monthNumber, 1, $year);
    }
}
