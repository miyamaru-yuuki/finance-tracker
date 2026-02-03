# Finance Tracker (Laravel API + Next.js)

## 起動方法
- バックエンド: `cd backend && php artisan serve` (デフォルト `http://localhost:8000`)
- フロントエンド: `cd frontend && npm run dev` (デフォルト `http://localhost:3000`)
- フロントとAPIのホスト/ポートが異なる場合は `NEXT_PUBLIC_API_BASE_URL` を設定。APIが認証を要求するため、Bearerトークンを付与する場合は `NEXT_PUBLIC_API_TOKEN` を設定してください。

## 認証 (Sanctum)
Bearer Token（personal access token）を使用します。作成例:
```bash
cd backend
php artisan tinker
>>> $user = \\App\\Models\\User::first();
>>> $user->createToken('cli')->plainTextToken;
```
取得した文字列を `Authorization: Bearer <token>` として利用。

## OpenAPI / Swagger
- Swagger UI: `http://localhost:8000/docs`
- OpenAPI JSON: `http://localhost:8000/docs/openapi.json`
- 生成: `cd backend && php artisan l5-swagger:generate`（`storage/api-docs/openapi.json` に出力）
- 型生成: `cd frontend && npx openapi-typescript ../backend/storage/api-docs/openapi.json -o src/lib/api-types.ts`

## API (Laravel, `auth:sanctum`)

| Method | Path | 説明 | 成功レスポンス |
| --- | --- | --- | --- |
| GET | /api/expense-categories | 自分のアクティブカテゴリ一覧 (sort_order asc, name asc) | 200 `{ data: ExpenseCategory[] }` |
| POST | /api/expense-categories | カテゴリ作成 (is_active=true 固定) | 201 `{ data: ExpenseCategory }` |
| PATCH | /api/expense-categories/{id} | カテゴリ更新 (name/slug/sort_order/is_active) | 200 `{ data: ExpenseCategory }` |
| GET | /api/expenses | 自分の支出一覧 | 200 `{ data: Expense[] }` |
| GET | /api/expenses/{id} | 支出詳細（自分のみ） | 200 `{ data: Expense }` |
| POST | /api/expenses | 支出作成 | 201 `{ data: Expense }` |
| PATCH | /api/expenses/{id} | 支出更新 | 200 `{ data: Expense }` |
| DELETE | /api/expenses/{id} | 支出削除 | 204 |

### スキーマ
- ExpenseCategory: `id, name, slug, sort_order, is_active`
- Expense: `id, spent_at (date), amount, expense_category_id, category (ExpenseCategory), memo, created_at, updated_at`

### バリデーション要点
- カテゴリ作成: name|required|max:50, slug|required|regex ^[a-z0-9_]+$|unique per user, sort_order|integer, is_active=true 固定
- カテゴリ更新: name/slug/sort_order/is_active を sometimes、slug はユーザー内ユニーク
- 支出作成: expense_category_id|required|exists:expense_categories,id,user_id=auth,is_active=true / spent_at|required|date / amount|required|integer|min:1 / memo|nullable|max:255
- 支出更新: 上記を個別に更新可（PATCH）。他ユーザーのデータは 404。
- is_active=false のカテゴリを指定すると 422。

## フロント (Next.js / App Router)
- 画面: `/expenses`
- 機能: カテゴリ選択付き追加フォーム、一覧、インライン編集、削除
- API 呼び出し: `fetch(<API_BASE>/api/..., { headers: { Authorization: Bearer <NEXT_PUBLIC_API_TOKEN> }})`

## データベース
- SQLite: `backend/database/database.sqlite`
- マイグレーション: `expense_categories` テーブル、`expenses` に `user_id` / `expense_category_id` を追加
- シード: `ExpenseSeeder` がユーザー・カテゴリ・支出のサンプルを投入

## テスト
`cd backend && php artisan test`  
Feature テストでカテゴリ/支出のCRUD、バリデーション、ユーザー境界、認証(401)をカバー済み。
