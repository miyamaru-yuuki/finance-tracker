# Finance Tracker

Laravel 12 API と Next.js App Router で構成した家計・経費管理アプリです。  
Cookie ベースの Sanctum 認証でログインし、支出管理、カテゴリ管理、月次レポート、承認フローを操作できます。

## 構成

- `backend`: Laravel API
- `frontend`: Next.js フロントエンド

## 起動方法

1. バックエンドを起動

```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate
php artisan db:seed
php artisan serve
```

2. フロントエンドを起動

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
例: `.env.local`

```bash
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8000
```

## 認証

このアプリのフロントエンドは Bearer トークンではなく、Sanctum の Cookie セッション認証を使います。

- ログイン時に `/sanctum/csrf-cookie` を取得
- `/login` にメールアドレスとパスワードを送信
- 以後は `credentials: "include"` でAPIを呼び出し

API単体の検証用として、`POST /api/tokens` による personal access token 発行エンドポイントも残していますが、Next.js 側の通常フローでは使っていません。

## 開発用ユーザー

シーダー実行後、以下の10ユーザーを利用できます。全員のパスワードは `password` です。

- 管理者: `demo@example.com`
- 一般ユーザー: `kenta@example.com`
- 一般ユーザー: `misaki@example.com`
- 一般ユーザー: `shota@example.com`
- 一般ユーザー: `yui@example.com`
- 一般ユーザー: `daiki@example.com`
- 一般ユーザー: `ayaka@example.com`
- 一般ユーザー: `ren@example.com`
- 一般ユーザー: `hina@example.com`
- 一般ユーザー: `yuto@example.com`

## 主な機能

- ログイン / ログアウト
- 支出の作成、更新、削除
- 支出一覧の検索、絞り込み、ページネーション
- 支出申請、承認、却下
- 個人カテゴリの管理
- 管理者による固定カテゴリ作成
- 月次サマリー表示
- OpenAPI / Swagger ドキュメント生成

## API概要

主な認証付きエンドポイント:

- `GET /api/me`
- `GET /api/expense-categories`
- `POST /api/expense-categories`
- `PATCH /api/expense-categories/{id}`
- `DELETE /api/expense-categories/{id}`
- `GET /api/expenses`
- `POST /api/expenses`
- `PATCH /api/expenses/{id}`
- `DELETE /api/expenses/{id}`
- `POST /api/expenses/{id}/submit`
- `POST /api/expenses/{id}/approve`
- `POST /api/expenses/{id}/reject`
- `GET /api/expenses/approval-queue`
- `GET /api/reports/summary`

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

## テスト

バックエンド:

```bash
cd backend
php artisan test
```

現状、Feature テストで認証、カテゴリ、支出 CRUD、排他制御、冪等性、監査ログ、承認フロー、レポートをカバーしています。
