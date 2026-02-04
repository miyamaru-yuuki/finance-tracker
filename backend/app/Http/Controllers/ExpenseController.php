<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreExpenseRequest;
use App\Http\Requests\UpdateExpenseRequest;
use App\Http\Resources\ExpenseResource;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use Illuminate\Http\Response;
use OpenApi\Attributes as OA;

#[OA\Tag(name: 'Expenses')]
class ExpenseController extends Controller
{
    #[OA\Get(
        path: '/api/expenses',
        summary: 'List expenses',
        tags: ['Expenses'],
        security: [['cookieAuth' => []]],
        responses: [
            new OA\Response(
                response: 200,
                description: 'List of expenses',
                content: new OA\JsonContent(
                    properties: [
                        new OA\Property(
                            property: 'data',
                            type: 'array',
                            items: new OA\Items(ref: '#/components/schemas/Expense')
                        ),
                    ]
                )
            ),
            new OA\Response(response: 401, description: 'Unauthorized'),
        ]
    )]
    public function index()
    {
        $expenses = Expense::query()
            ->with('expenseCategory')
            ->where('user_id', auth()->id())
            ->orderByDesc('spent_on')
            ->orderByDesc('created_at')
            ->get();

        return ExpenseResource::collection($expenses);
    }

    #[OA\Post(
        path: '/api/expenses',
        summary: 'Create expense',
        tags: ['Expenses'],
        security: [['cookieAuth' => []]],
        requestBody: new OA\RequestBody(
            required: true,
            content: new OA\JsonContent(ref: '#/components/schemas/ExpenseCreateRequest')
        ),
        responses: [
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
    public function store(StoreExpenseRequest $request)
    {
        $data = $request->validated();

        $category = ExpenseCategory::query()
            ->whereKey($data['expense_category_id'])
            ->where('user_id', $request->user()->id)
            ->firstOrFail();

        $expense = Expense::create([
            'user_id' => $request->user()->id,
            'expense_category_id' => $data['expense_category_id'],
            'spent_on' => $data['spent_at'],
            'amount' => $data['amount'],
            'note' => $data['memo'] ?? null,
            'category' => $category->name,
        ]);

        return (new ExpenseResource($expense->load('expenseCategory')))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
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
    public function show(Expense $expense)
    {
        $this->assertOwned($expense);

        return new ExpenseResource($expense->load('expenseCategory'));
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
            new OA\Response(response: 404, description: 'Not found'),
            new OA\Response(
                response: 422,
                description: 'Validation error',
                content: new OA\JsonContent(ref: '#/components/schemas/ValidationError')
            ),
            new OA\Response(response: 401, description: 'Unauthorized'),
        ]
    )]
    public function update(UpdateExpenseRequest $request, Expense $expense)
    {
        $this->assertOwned($expense);

        $data = $request->validated();
        $updates = [];

        if (array_key_exists('expense_category_id', $data)) {
            $category = ExpenseCategory::query()
                ->whereKey($data['expense_category_id'])
                ->where('user_id', $request->user()->id)
                ->where('is_active', true)
                ->firstOrFail();

            $updates['expense_category_id'] = $data['expense_category_id'];
            $updates['category'] = $category->name;
        }

        if (array_key_exists('spent_at', $data)) {
            $updates['spent_on'] = $data['spent_at'];
        }

        if (array_key_exists('amount', $data)) {
            $updates['amount'] = $data['amount'];
        }

        if (array_key_exists('memo', $data)) {
            $updates['note'] = $data['memo'];
        }

        if ($updates !== []) {
            $expense->update($updates);
        }

        return new ExpenseResource($expense->load('expenseCategory'));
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
    public function destroy(Expense $expense): Response
    {
        $this->assertOwned($expense);
        $expense->delete();

        return response()->noContent();
    }

    private function assertOwned(Expense $expense): void
    {
        if ($expense->user_id !== auth()->id()) {
            abort(Response::HTTP_NOT_FOUND);
        }
    }
}
