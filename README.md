# Finance Tracker (Laravel API + Next.js)

## 起動方法
- バックエンド: `cd backend && php artisan serve` (デフォルト `http://localhost:8000`)
- フロントエンド: `cd frontend && npm run dev` (デフォルト `http://localhost:3000`)
- フロントとAPIのホスト/ポートが異なる場合は、フロント側で `NEXT_PUBLIC_API_BASE_URL` を設定してください。

## OpenAPI / Swagger
- Swagger UI: `http://localhost:8000/docs`
- OpenAPI JSON: `http://localhost:8000/docs/openapi.json`
- 生成: `cd backend && php artisan l5-swagger:generate`（`storage/api-docs/openapi.json` に出力）

### Next.js 型生成
- 依存追加（ネット接続時）: `cd frontend && npm install --save-dev openapi-typescript`
- 型生成: `npm run gen:api`（`src/lib/api-types.ts` に出力）

## API (Laravel)
`Route::apiResource('expenses', ExpenseController::class);`

| Method | Path | 説明 | 成功レスポンス |
| --- | --- | --- | --- |
| GET | /api/expenses | 一覧 | 200 `{ data: Expense[] }` |
| GET | /api/expenses/{id} | 詳細 | 200 `{ data: Expense }` |
| POST | /api/expenses | 作成 | 201 `{ data: Expense }` |
| PATCH | /api/expenses/{id} | 更新 | 200 `{ data: Expense }` |
| DELETE | /api/expenses/{id} | 削除 | 204 |

Expenseフィールド: `id, spent_on (date), amount (int), category (string<=50), note (string<=255|null), created_at, updated_at`

### バリデーション (FormRequest)
- spent_on: required, date
- amount: required, integer, min:1
- category: required, string, max:50
- note: nullable, string, max:255

### テスト
`cd backend && php artisan test`  
Featureテストで CRUD / バリデーション / 404 をカバー済み。

## フロント (Next.js / App Router)
- 画面: `/expenses`
- 機能: 追加フォーム（useState）、一覧、インライン編集、削除
- エラーハンドリング: 422 のときフィールド別に表示、404/その他はメッセージ表示
- API 呼び出し: `fetch(`${NEXT_PUBLIC_API_BASE_URL||http://localhost:8000}/api/expenses`)`

## データベース
- SQLite: `backend/database/database.sqlite`
- シード: `ExpenseSeeder` にテストデータを投入済み
