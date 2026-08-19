# Finance Tracker

Laravel 12 API と Next.js App Router で構成した、家計・経費管理アプリです。  
Cookie ベースの Sanctum 認証でログインし、支出管理、カテゴリ管理、予算管理、月次レポート、世帯共有、承認フロー、監査ログを操作できます。

## このアプリで確認できること

- Laravel の API 設計、Form Request、Policy、Resource、Feature Test
- Next.js App Router による認証付き画面、Server Component と Client Component の使い分け
- Sanctum Cookie 認証と CSRF 対応
- OpenAPI から TypeScript 型を生成する API 契約ベースの開発
- 排他制御、冪等性、監査ログ、Outbox など、実務を意識したバックエンド設計

## 技術スタック

| 領域 | 使用技術 |
| --- | --- |
| Backend | Laravel 12, PHP 8.2, Laravel Sanctum, PHPUnit |
| Frontend | Next.js App Router, React, TypeScript, Tailwind CSS |
| API Docs | l5-swagger, OpenAPI, openapi-typescript |
| Database | SQLite local default |
| Queue / Async | Laravel queue, Outbox table |

## 構成

```text
finance-tracker/
├── backend/   # Laravel API
└── frontend/  # Next.js frontend
```

## 主な機能

### 認証

- ログイン / ログアウト
- Sanctum Cookie セッション認証
- API検証用 personal access token 発行
- セッション切れ時のフロントエンド通知

### 支出管理

- 支出の作成、更新、削除
- 支出一覧の検索、絞り込み、ソート、ページネーション
- カテゴリ別、日付別、金額範囲での絞り込み
- `Idempotency-Key` による二重登録防止
- `lock_version` による楽観的排他制御

### 承認フロー

- 下書き支出の申請
- 管理者による承認 / 却下
- 却下理由の保存
- 承認待ち一覧
- 不正な状態遷移の制御

### カテゴリ管理

- 個人カテゴリの作成、更新、削除
- 管理者による固定カテゴリ作成
- 無効化されたカテゴリの利用制限
- ユーザー別カテゴリと共通カテゴリの表示制御

### 予算管理

- 月別、カテゴリ別の予算登録
- 予算金額と通知しきい値の管理
- 月次支出との比較
- 超過、しきい値到達、通常のアラート判定

### レポート

- 月次サマリー
- 日別支出集計
- カテゴリ別支出集計
- 予算消化状況
- 世帯単位の月次、カテゴリ別、メンバー別レポート

### 世帯管理

- 世帯の作成、更新、削除
- 世帯メンバー一覧
- メール招待用トークン発行
- 招待承認
- 世帯単位の支出共有
- メンバー削除権限の制御

### 監査ログ

- 支出、世帯などの主要操作を記録
- 実行ユーザー、対象モデル、変更前後、リクエスト情報を保存
- 管理者向け監査ログ画面

### Outbox

- 支出作成メール、予算アラート、世帯招待などの通知イベントを Outbox に保存
- `outbox:dispatch` コマンドで外部 webhook へ送信
- 送信失敗時のリトライ、バックオフ、ロック情報を管理

## 設計上のポイント

### Cookie ベースの Sanctum 認証

フロントエンドの通常フローでは Bearer トークンを使わず、Sanctum の Cookie セッション認証を採用しています。  
ログイン時に `/sanctum/csrf-cookie` を取得し、以後は `credentials: "include"` と `X-XSRF-TOKEN` で API を呼び出します。

API単体の検証用として `POST /api/tokens` による personal access token 発行エンドポイントも残していますが、Next.js 側の通常フローでは使っていません。

### API 契約ベースの型管理

Laravel 側で OpenAPI ドキュメントを生成し、Next.js 側では `openapi-typescript` で TypeScript 型を生成します。  
API レスポンスやリクエスト型をフロントエンドで使い回し、バックエンドとフロントエンドの型ずれを減らしています。

### 楽観的排他制御

支出更新、申請、承認、却下では `lock_version` を使い、古い画面からの更新が最新データを上書きしないようにしています。  
競合時は現在の `lock_version` を返し、フロントエンド側で再読み込みを促せる設計にしています。

### 冪等性

支出作成では `Idempotency-Key` を受け取り、同じキーで再送されたリクエストが重複登録にならないようにしています。  
通信リトライや二重クリックが起きても、同じ支出が複数作成されないことを Feature Test で確認しています。

### 監査ログ

主要な更新系操作では、操作ユーザー、対象、変更前後、リクエストID、パス、HTTPメソッドなどを記録します。  
後から「誰が、いつ、何を変更したか」を追えるようにしています。

### Outbox パターン

通知メールや webhook 送信のような副作用を、DB トランザクション内で Outbox に保存します。  
送信処理は別コマンドで行い、失敗時はリトライ可能にしています。

## 起動方法

### Backend

```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate
php artisan db:seed
php artisan serve
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

デフォルトURL:

- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:8000`
- Swagger UI: `http://localhost:8000/docs`

`NEXT_PUBLIC_API_BASE_URL` を設定すると、フロントエンドの接続先APIを変更できます。

例: `frontend/.env.local`

```bash
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8000
```

## 開発用ユーザー

シーダー実行後、以下の10ユーザーを利用できます。全員のパスワードは `password` です。

> [!IMPORTANT]
> 以下のアカウントとパスワードは、ローカル開発・動作確認専用のダミーデータです。公開環境では使用しないでください。

| 権限 | メールアドレス |
| --- | --- |
| 管理者 | `demo@example.com` |
| 一般ユーザー | `kenta@example.com` |
| 一般ユーザー | `misaki@example.com` |
| 一般ユーザー | `shota@example.com` |
| 一般ユーザー | `yui@example.com` |
| 一般ユーザー | `daiki@example.com` |
| 一般ユーザー | `ayaka@example.com` |
| 一般ユーザー | `ren@example.com` |
| 一般ユーザー | `hina@example.com` |
| 一般ユーザー | `yuto@example.com` |

## API概要

主な認証付きエンドポイント:

| 機能 | エンドポイント |
| --- | --- |
| ログインユーザー | `GET /api/me` |
| カテゴリ | `GET /api/expense-categories` |
| カテゴリ | `POST /api/expense-categories` |
| カテゴリ | `PATCH /api/expense-categories/{id}` |
| カテゴリ | `DELETE /api/expense-categories/{id}` |
| 固定カテゴリ | `POST /api/admin/expense-categories/fixed` |
| 支出 | `GET /api/expenses` |
| 支出 | `POST /api/expenses` |
| 支出 | `PATCH /api/expenses/{id}` |
| 支出 | `DELETE /api/expenses/{id}` |
| 承認フロー | `POST /api/expenses/{id}/submit` |
| 承認フロー | `POST /api/expenses/{id}/approve` |
| 承認フロー | `POST /api/expenses/{id}/reject` |
| 承認フロー | `GET /api/expenses/approval-queue` |
| 予算 | `GET /api/budgets` |
| 予算 | `POST /api/budgets` |
| 予算 | `PATCH /api/budgets/{id}` |
| 予算 | `DELETE /api/budgets/{id}` |
| レポート | `GET /api/reports/summary` |
| レポート | `GET /api/reports/budget-summary` |
| 世帯 | `GET /api/households` |
| 世帯 | `POST /api/households` |
| 世帯 | `GET /api/households/{household}` |
| 世帯 | `PATCH /api/households/{household}` |
| 世帯 | `DELETE /api/households/{household}` |
| 世帯メンバー | `GET /api/households/{household}/members` |
| 世帯招待 | `POST /api/households/{household}/invitations` |
| 世帯招待 | `GET /api/household-invitations/{token}` |
| 世帯招待 | `POST /api/household-invitations/{token}/accept` |
| 世帯レポート | `GET /api/households/{household}/reports/monthly` |
| 世帯レポート | `GET /api/households/{household}/reports/categories` |
| 世帯レポート | `GET /api/households/{household}/reports/members` |
| 監査ログ | `GET /api/admin/audit-logs` |

## OpenAPI / 型生成

バックエンドでOpenAPIを生成:

```bash
cd backend
php artisan l5-swagger:generate
```

フロントエンドの型を再生成:

```bash
cd frontend
npm run gen:api
```

生成された型は `frontend/src/lib/api-types.ts` で利用します。

## テスト

バックエンド:

```bash
cd backend
php artisan test
```

Feature Test で主に以下を確認しています。

- 認証
- 支出 CRUD
- カテゴリ CRUD
- 予算 CRUD
- 予算アラート通知
- レポート集計
- 世帯管理
- 支出承認フロー
- 楽観的排他制御
- 冪等性
- 監査ログ

フロントエンド:

```bash
cd frontend
npm run lint
npm run build
```

## 今後の改善候補

- GitHub Actions による CI 追加
- Docker Compose による起動手順の簡略化
- フロントエンドの自動テスト追加
- レポート画面のグラフ表示
- README への画面スクリーンショット追加
