支出が登録されました。

expense_id: {{ $payload['expense_id'] ?? '' }}
category: {{ $payload['category'] ?? '' }}
amount: {{ $payload['amount'] ?? '' }}
spent_on: {{ $payload['spent_on'] ?? '' }}
@isset($payload['note'])
note: {{ $payload['note'] }}
@endisset
