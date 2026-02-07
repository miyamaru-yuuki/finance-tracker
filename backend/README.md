# Outbox (学習用セットアップ)

このプロジェクトには、Outbox パターンの最小構成実装が含まれています。artisan コマンドで Outbox に積み、Webhook.site に POST して送信状況を観察できます。

## セットアップ

1. ブラウザで Webhook.site を開き、受信用 URL を作成します。
2. `.env` に URL を設定します。

```bash
OUTBOX_WEBHOOK_URL="https://webhook.site/your-unique-id"
```

## マイグレーション

```bash
php artisan migrate
```

## Outbox へ積む

```bash
php artisan outbox:enqueue ProgramUpdated --payload='{"program_id":123,"action":"updated"}'
```

`--payload` を省略すると、サンプル JSON が自動生成されます。

## 送信ワーカー

```bash
php artisan outbox:dispatch --limit=10
```

ログには「送信開始」「成功」「失敗」と、HTTP ステータス / レスポンス本文が出力されます。

## 失敗とリトライの挙動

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

## コマンド一覧

- `php artisan outbox:enqueue {event_type} {--payload=}`
- `php artisan outbox:dispatch {--limit=20} {--dry-run}`
