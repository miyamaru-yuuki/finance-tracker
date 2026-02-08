# Outbox と支出メール通知（学習用）

このプロジェクトには、Outbox パターンの最小構成実装と「支出作成 → Outbox → 手動メール送信」の流れが含まれています。UI は使わず artisan コマンドで動かします。

## セットアップ

1. Webhook.site を開き、受信用 URL を作成します。
2. `.env` に URL と通知先メールアドレスを設定します。

```bash
OUTBOX_WEBHOOK_URL="https://webhook.site/your-unique-id"
EXPENSE_NOTIFY_TO="your-email@example.com"
```

## マイグレーション

```bash
php artisan migrate
```

## Outbox（Webhook.site）

### Outbox に積む

```bash
php artisan outbox:enqueue ProgramUpdated --payload='{"program_id":123,"action":"updated"}'
```

`--payload` を省略すると、サンプル JSON が自動生成されます。

### 送信ワーカー

```bash
php artisan outbox:dispatch --limit=10
```

ログには「送信開始」「成功」「失敗」と、HTTP ステータス / レスポンス本文が出力されます。

### 失敗とリトライの挙動

失敗を再現するには、URL をわざと間違えます。

```bash
OUTBOX_WEBHOOK_URL="https://webhook.site/invalid-id"
```

```bash
php artisan outbox:dispatch --limit=10
```

以下を確認できます。

- `attempts` の増加
- `available_at` が未来に設定される（指数バックオフ・最大 5 分）
- `available_at` 到達後に再実行すると再送される

Webhook.site ではタイムアウト再現が難しいため、タイムアウト確認をしたい場合は以下のような遅延エンドポイントを使ってください。

```bash
https://httpbin.org/delay/10
```

## 支出メール通知（Outbox → 手動送信）

### 流れ

1. API で支出（Expense）を作成
2. Outbox に `ExpenseCreatedMail` が積まれる
3. artisan コマンドで手動送信

### 手動送信コマンド

```bash
php artisan outbox:dispatch-expense-mail --dry-run
php artisan outbox:dispatch-expense-mail --limit=10
php artisan outbox:dispatch-expense-mail --only-expense-id=123
```

- `--dry-run` は件数表示のみで送信しません
- `--only-expense-id` は `payload.expense_id` で絞り込みます

### 失敗時の挙動

失敗すると以下が更新されます。

- `attempts` が増える
- `available_at` が未来に設定される（指数バックオフ・最大 5 分）
- 次回実行時、`available_at` 到達後に再送される

## コマンド一覧

- `php artisan outbox:enqueue {event_type} {--payload=}`
- `php artisan outbox:dispatch {--limit=20} {--dry-run}`
- `php artisan outbox:dispatch-expense-mail {--limit=20} {--dry-run} {--only-expense-id=}`
