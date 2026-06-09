予算アラート

month: {{ $payload['month'] ?? '' }}
alert_level: {{ $payload['alert_level'] ?? '' }}
user: {{ $payload['user_name'] ?? '' }} <{{ $payload['user_email'] ?? '' }}>
category: {{ $payload['category_name'] ?? '' }}
budget_amount: {{ $payload['budget_amount'] ?? '' }}
spent_amount: {{ $payload['spent_amount'] ?? '' }}
remaining_amount: {{ $payload['remaining_amount'] ?? '' }}
usage_rate: {{ $payload['usage_rate'] ?? '' }}%
threshold: {{ $payload['alert_threshold'] ?? '' }}%
