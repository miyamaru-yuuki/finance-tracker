<?php

namespace App\Http\Controllers;

use App\Http\Requests\ExpenseStatusTransitionRequest;
use App\Http\Requests\ListExpensesRequest;
use App\Http\Requests\StoreExpenseRequest;
use App\Http\Requests\UpdateExpenseRequest;
use App\Http\Resources\ExpenseResource;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\OutboxMessage;
use App\Services\AuditLogService;
use App\Services\ExpenseService;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Http\Response;
use Illuminate\Http\Request;
use OpenApi\Attributes as OA;

#[OA\Tag(name: 'Expenses')]
class ExpenseController extends Controller
{
    #[OA\Get(
        path: '/api/expenses',
        summary: 'List expenses (paged)',
        tags: ['Expenses'],
        security: [['cookieAuth' => []]],
        parameters: [
            new OA\Parameter(name: 'page', in: 'query', schema: new OA\Schema(type: 'integer', minimum: 1)),
            new OA\Parameter(name: 'per_page', in: 'query', schema: new OA\Schema(type: 'integer', minimum: 1, maximum: 100), description: 'Default 20'),
            new OA\Parameter(name: 'sort', in: 'query', schema: new OA\Schema(type: 'string', enum: ['spent_at', 'amount', 'created_at']), description: 'Default spent_at'),
            new OA\Parameter(name: 'order', in: 'query', schema: new OA\Schema(type: 'string', enum: ['asc', 'desc']), description: 'Default desc'),
            new OA\Parameter(name: 'category_id', in: 'query', schema: new OA\Schema(type: 'integer', format: 'int64')),
            new OA\Parameter(name: 'q', in: 'query', schema: new OA\Schema(type: 'string'), description: 'Search memo/category partial'),
            new OA\Parameter(name: 'from', in: 'query', schema: new OA\Schema(type: 'string', format: 'date')),
            new OA\Parameter(name: 'to', in: 'query', schema: new OA\Schema(type: 'string', format: 'date')),
            new OA\Parameter(name: 'min_amount', in: 'query', schema: new OA\Schema(type: 'integer', minimum: 1)),
            new OA\Parameter(name: 'max_amount', in: 'query', schema: new OA\Schema(type: 'integer', minimum: 1)),
        ],
        responses: [
            new OA\Response(
                response: 200,
                description: 'Paged list of expenses',
                content: new OA\JsonContent(
                    properties: [
                        new OA\Property(
                            property: 'data',
                            type: 'array',
                            items: new OA\Items(ref: '#/components/schemas/Expense')
                        ),
                        new OA\Property(property: 'links', ref: '#/components/schemas/PaginationLinks'),
                        new OA\Property(property: 'meta', ref: '#/components/schemas/PaginationMeta'),
                    ]
                )
            ),
            new OA\Response(response: 401, description: 'Unauthorized'),
            new OA\Response(response: 422, description: 'Validation error'),
        ]
    )]
    public function index(ListExpensesRequest $request)
    {
        $validated = $request->validated();

        // category_id is validated for format; ensure it belongs to user or 404
        if (! empty($validated['category_id'])) {
            ExpenseCategory::query()
                ->whereKey($validated['category_id'])
                ->visibleTo($request->user())
                ->firstOrFail();
        }

        $query = Expense::query()
            ->with(['expenseCategory', 'user'])
            ->visibleTo($request->user())
            ->filter($validated)
            ->sort(
                $validated['sort'] ?? 'spent_at',
                $validated['order'] ?? 'desc'
            );

        $perPage = $validated['per_page'] ?? 20;

        $expenses = $query->paginate($perPage)->appends($request->query());

        return ExpenseResource::collection($expenses);
    }

    public function approvalQueue(ListExpensesRequest $request)
    {
        abort_unless($request->user()->isAdmin(), Response::HTTP_FORBIDDEN);

        $validated = $request->validated();
        $query = Expense::query()
            ->with(['expenseCategory', 'user'])
            ->where('status', Expense::STATUS_SUBMITTED)
            ->filter($validated)
            ->sort(
                $validated['sort'] ?? 'spent_at',
                $validated['order'] ?? 'desc'
            );

        $perPage = $validated['per_page'] ?? 20;
        $expenses = $query->paginate($perPage)->appends($request->query());

        return ExpenseResource::collection($expenses);
    }

    #[OA\Post(
        path: '/api/expenses',
        summary: 'Create expense',
        tags: ['Expenses'],
        security: [['cookieAuth' => []]],
        parameters: [
            new OA\Parameter(
                name: 'Idempotency-Key',
                in: 'header',
                required: false,
                schema: new OA\Schema(type: 'string'),
                example: '550e8400-e29b-41d4-a716-446655440000',
                description: 'Same key returns same result without creating duplicates'
            ),
        ],
        requestBody: new OA\RequestBody(
            required: true,
            content: new OA\JsonContent(ref: '#/components/schemas/ExpenseCreateRequest')
        ),
        responses: [
            new OA\Response(
                response: 200,
                description: 'OK (idempotent replay)',
                content: new OA\JsonContent(
                    properties: [
                        new OA\Property(property: 'data', ref: '#/components/schemas/Expense'),
                    ]
                )
            ),
            new OA\Response(
                response: 201,
                description: 'Created',
                content: new OA\JsonContent(
                    properties: [
                        new OA\Property(property: 'data', ref: '#/components/schemas/Expense'),
                    ]
                )
            ),
            new OA\Response(
                response: 422,
                description: 'Validation error',
                content: new OA\JsonContent(ref: '#/components/schemas/ValidationError')
            ),
            new OA\Response(response: 401, description: 'Unauthorized'),
        ]
    )]
    public function store(StoreExpenseRequest $request, AuditLogService $auditLogService)
    {
        $data = $request->validated();
        $userId = $request->user()->id;
        $idempotencyKey = $request->header('Idempotency-Key');

        try {
            [$expense, $created] = DB::transaction(function () use ($data, $userId, $idempotencyKey, $request) {
                $category = ExpenseCategory::query()
                    ->whereKey($data['expense_category_id'])
                    ->visibleTo($request->user())
                    ->where('is_active', true)
                    ->firstOrFail();

                $householdId = $request->user()->activeHouseholdId();

                if ($idempotencyKey) {
                    $existing = Expense::query()
                        ->where('user_id', $userId)
                        ->where('idempotency_key', $idempotencyKey)
                        ->first();

                    if ($existing) {
                        return [$existing, false];
                    }
                }

                $expense = Expense::create([
                    'user_id' => $userId,
                    'household_id' => $householdId,
                    'expense_category_id' => $data['expense_category_id'],
                    'spent_on' => $data['spent_at'],
                    'amount' => $data['amount'],
                    'note' => $data['memo'] ?? null,
                    'category' => $category->name,
                    'idempotency_key' => $idempotencyKey,
                ]);

                OutboxMessage::create([
                    'event_type' => 'ExpenseCreatedMail',
                    'payload' => [
                        'expense_id' => $expense->id,
                        'user_id' => $userId,
                        'amount' => $expense->amount,
                        'spent_on' => optional($expense->spent_on)->toDateString(),
                        'category' => $expense->category,
                        'note' => $expense->note,
                        'request_idempotency_key' => $idempotencyKey,
                        'occurred_at' => now()->toIso8601String(),
                    ],
                    'status' => OutboxMessage::STATUS_PENDING,
                ]);

                return [$expense, true];
            });
        } catch (QueryException $e) {
            if (! $idempotencyKey) {
                throw $e;
            }

            $expense = Expense::query()
                ->where('user_id', $userId)
                ->where('idempotency_key', $idempotencyKey)
                ->first();

            if (! $expense) {
                throw $e;
            }

            $created = false;
        }

        if ($created) {
            $auditLogService->record(
                action: 'expense.created',
                actor: $request->user(),
                request: $request,
                target: $expense,
                after: $expense->getAttributes(),
            );
        }

        return (new ExpenseResource($expense->load('expenseCategory')))
            ->response()
            ->setStatusCode($created ? Response::HTTP_CREATED : Response::HTTP_OK);
    }

    #[OA\Get(
        path: '/api/expenses/{id}',
        summary: 'Get expense detail',
        tags: ['Expenses'],
        security: [['cookieAuth' => []]],
        parameters: [
            new OA\Parameter(name: 'id', in: 'path', required: true, schema: new OA\Schema(type: 'integer', format: 'int64'))
        ],
        responses: [
            new OA\Response(
                response: 200,
                description: 'Expense detail',
                content: new OA\JsonContent(
                    properties: [
                        new OA\Property(property: 'data', ref: '#/components/schemas/Expense'),
                    ]
                )
            ),
            new OA\Response(response: 404, description: 'Not found'),
            new OA\Response(response: 401, description: 'Unauthorized'),
        ]
    )]
    public function show(Request $request, int $id)
    {
        $expense = Expense::query()
            ->visibleTo($request->user())
            ->with('expenseCategory')
            ->whereKey($id)
            ->firstOrFail();

        $this->authorize('view', $expense);

        return new ExpenseResource($expense);
    }

    #[OA\Patch(
        path: '/api/expenses/{id}',
        summary: 'Update expense',
        tags: ['Expenses'],
        security: [['cookieAuth' => []]],
        parameters: [
            new OA\Parameter(name: 'id', in: 'path', required: true, schema: new OA\Schema(type: 'integer', format: 'int64'))
        ],
        requestBody: new OA\RequestBody(
            required: true,
            content: new OA\JsonContent(ref: '#/components/schemas/ExpenseUpdateRequest')
        ),
        responses: [
            new OA\Response(
                response: 200,
                description: 'Updated',
                content: new OA\JsonContent(
                    properties: [
                        new OA\Property(property: 'data', ref: '#/components/schemas/Expense'),
                    ]
                )
            ),
            new OA\Response(
                response: 409,
                description: 'Conflict (optimistic lock)',
                content: new OA\JsonContent(
                    properties: [
                        new OA\Property(property: 'message', type: 'string', example: 'Conflict: the resource was modified by another request.'),
                        new OA\Property(property: 'code', type: 'string', example: 'RESOURCE_CONFLICT'),
                        new OA\Property(property: 'current_lock_version', type: 'integer', example: 5),
                    ]
                )
            ),
            new OA\Response(response: 404, description: 'Not found'),
            new OA\Response(
                response: 422,
                description: 'Validation error',
                content: new OA\JsonContent(ref: '#/components/schemas/ValidationError')
            ),
            new OA\Response(response: 401, description: 'Unauthorized'),
        ]
    )]
    public function update(UpdateExpenseRequest $request, int $id, ExpenseService $expenseService)
    {
        $expense = Expense::query()
            ->visibleTo($request->user())
            ->whereKey($id)
            ->firstOrFail();

        $this->authorize('update', $expense);
        $result = $expenseService->updateExpense(
            expense: $expense,
            data: $request->validated(),
            actor: $request->user(),
            request: $request,
        );

        if ($result['conflict']) {
            return $this->conflictResponse($result['current_lock_version']);
        }

        return new ExpenseResource($result['expense']->refresh()->load('expenseCategory'));
    }

    public function submit(ExpenseStatusTransitionRequest $request, int $id, ExpenseService $expenseService)
    {
        $expense = Expense::query()
            ->visibleTo($request->user())
            ->whereKey($id)
            ->firstOrFail();

        $this->authorize('submit', $expense);
        $result = $expenseService->submitExpense(
            expense: $expense,
            expectedVersion: (int) $request->validated('lock_version'),
            actor: $request->user(),
            request: $request,
        );

        if ($result['conflict']) {
            return $this->conflictResponse($result['current_lock_version']);
        }

        return new ExpenseResource($result['expense']->refresh()->load('expenseCategory'));
    }

    public function approve(ExpenseStatusTransitionRequest $request, int $id, ExpenseService $expenseService)
    {
        abort_unless($request->user()->isAdmin(), Response::HTTP_FORBIDDEN);

        $expense = Expense::query()
            ->with('user')
            ->whereKey($id)
            ->firstOrFail();

        $this->authorize('approve', $expense);
        $result = $expenseService->approveExpense(
            expense: $expense,
            expectedVersion: (int) $request->validated('lock_version'),
            actor: $request->user(),
            request: $request,
        );

        if ($result['conflict']) {
            return $this->conflictResponse($result['current_lock_version']);
        }

        return new ExpenseResource($result['expense']->refresh()->load(['expenseCategory', 'user']));
    }

    public function reject(ExpenseStatusTransitionRequest $request, int $id, ExpenseService $expenseService)
    {
        abort_unless($request->user()->isAdmin(), Response::HTTP_FORBIDDEN);

        $expense = Expense::query()
            ->with('user')
            ->whereKey($id)
            ->firstOrFail();

        $this->authorize('reject', $expense);
        $result = $expenseService->rejectExpense(
            expense: $expense,
            expectedVersion: (int) $request->validated('lock_version'),
            actor: $request->user(),
            request: $request,
            reason: $request->validated('rejection_reason'),
        );

        if ($result['conflict']) {
            return $this->conflictResponse($result['current_lock_version']);
        }

        return new ExpenseResource($result['expense']->refresh()->load(['expenseCategory', 'user']));
    }

    #[OA\Delete(
        path: '/api/expenses/{id}',
        summary: 'Delete expense',
        tags: ['Expenses'],
        security: [['cookieAuth' => []]],
        parameters: [
            new OA\Parameter(name: 'id', in: 'path', required: true, schema: new OA\Schema(type: 'integer', format: 'int64'))
        ],
        responses: [
            new OA\Response(response: 204, description: 'No content'),
            new OA\Response(response: 404, description: 'Not found'),
            new OA\Response(response: 401, description: 'Unauthorized'),
        ]
    )]
    public function destroy(Request $request, int $id, ExpenseService $expenseService): Response
    {
        $expense = Expense::query()
            ->visibleTo($request->user())
            ->whereKey($id)
            ->firstOrFail();

        $this->authorize('delete', $expense);
        $expenseService->deleteExpense(
            expense: $expense,
            actor: $request->user(),
            request: $request,
        );

        return response()->noContent();
    }

    private function conflictResponse(?int $currentLockVersion)
    {
        return response()->json([
            'message' => 'Conflict: the resource was modified by another request.',
            'code' => 'RESOURCE_CONFLICT',
            'current_lock_version' => $currentLockVersion,
        ], Response::HTTP_CONFLICT);
    }
}
