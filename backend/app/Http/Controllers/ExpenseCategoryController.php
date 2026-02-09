<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreExpenseCategoryRequest;
use App\Http\Requests\UpdateExpenseCategoryRequest;
use App\Http\Requests\StoreFixedExpenseCategoryRequest;
use App\Http\Resources\ExpenseCategoryResource;
use App\Models\ExpenseCategory;
use Illuminate\Http\Response;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use OpenApi\Attributes as OA;

#[OA\Tag(name: 'Expense Categories')]
class ExpenseCategoryController extends Controller
{
    #[OA\Get(
        path: '/api/expense-categories',
        summary: 'List expense categories',
        security: [['cookieAuth' => []]],
        responses: [
            new OA\Response(
                response: 200,
                description: 'List of categories',
                content: new OA\JsonContent(
                    properties: [
                        new OA\Property(
                            property: 'data',
                            type: 'array',
                            items: new OA\Items(ref: '#/components/schemas/ExpenseCategory')
                        ),
                    ]
                )
            ),
            new OA\Response(response: 401, description: 'Unauthorized'),
        ]
    )]
    public function index(Request $request)
    {
        $categories = ExpenseCategory::query()
            ->visibleTo($request->user())
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();

        return ExpenseCategoryResource::collection($categories);
    }

    #[OA\Get(
        path: '/api/expense-categories/{id}',
        summary: 'Get expense category detail',
        security: [['cookieAuth' => []]],
        parameters: [
            new OA\Parameter(
                name: 'id',
                in: 'path',
                required: true,
                schema: new OA\Schema(type: 'integer', format: 'int64')
            ),
        ],
        responses: [
            new OA\Response(
                response: 200,
                description: 'Category detail',
                content: new OA\JsonContent(
                    properties: [
                        new OA\Property(property: 'data', ref: '#/components/schemas/ExpenseCategory'),
                    ]
                )
            ),
            new OA\Response(response: 404, description: 'Not found'),
            new OA\Response(response: 401, description: 'Unauthorized'),
        ]
    )]
    public function show(Request $request, int $id)
    {
        $category = ExpenseCategory::query()
            ->visibleTo($request->user())
            ->whereKey($id)
            ->firstOrFail();

        $this->authorize('view', $category);

        return new ExpenseCategoryResource($category);
    }

    #[OA\Post(
        path: '/api/expense-categories',
        summary: 'Create expense category',
        security: [['cookieAuth' => []]],
        requestBody: new OA\RequestBody(
            required: true,
            content: new OA\JsonContent(ref: '#/components/schemas/ExpenseCategoryCreateRequest')
        ),
        responses: [
            new OA\Response(
                response: 201,
                description: 'Created',
                content: new OA\JsonContent(
                    properties: [
                        new OA\Property(property: 'data', ref: '#/components/schemas/ExpenseCategory'),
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
    public function store(StoreExpenseCategoryRequest $request)
    {
        $category = ExpenseCategory::create(array_merge(
            $request->validated(),
            [
                'user_id' => $request->user()->id,
                'is_active' => true,
            ]
        ));

        return (new ExpenseCategoryResource($category))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    #[OA\Post(
        path: '/api/admin/expense-categories/fixed',
        summary: 'Create fixed expense category',
        security: [['cookieAuth' => []]],
        requestBody: new OA\RequestBody(
            required: true,
            content: new OA\JsonContent(ref: '#/components/schemas/ExpenseCategoryCreateRequest')
        ),
        responses: [
            new OA\Response(
                response: 201,
                description: 'Created',
                content: new OA\JsonContent(
                    properties: [
                        new OA\Property(property: 'data', ref: '#/components/schemas/ExpenseCategory'),
                    ]
                )
            ),
            new OA\Response(response: 403, description: 'Forbidden'),
            new OA\Response(
                response: 422,
                description: 'Validation error',
                content: new OA\JsonContent(ref: '#/components/schemas/ValidationError')
            ),
            new OA\Response(response: 401, description: 'Unauthorized'),
        ]
    )]
    public function storeFixed(StoreFixedExpenseCategoryRequest $request)
    {
        $this->authorize('createFixed', ExpenseCategory::class);

        $category = ExpenseCategory::create(array_merge(
            $request->validated(),
            [
                'user_id' => null,
                'is_active' => true,
            ]
        ));

        return (new ExpenseCategoryResource($category))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    #[OA\Patch(
        path: '/api/expense-categories/{id}',
        summary: 'Update expense category',
        security: [['cookieAuth' => []]],
        parameters: [
            new OA\Parameter(
                name: 'id',
                in: 'path',
                required: true,
                schema: new OA\Schema(type: 'integer', format: 'int64')
            ),
        ],
        requestBody: new OA\RequestBody(
            required: true,
            content: new OA\JsonContent(ref: '#/components/schemas/ExpenseCategoryUpdateRequest')
        ),
        responses: [
            new OA\Response(
                response: 200,
                description: 'Updated',
                content: new OA\JsonContent(
                    properties: [
                        new OA\Property(property: 'data', ref: '#/components/schemas/ExpenseCategory'),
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
    public function update(UpdateExpenseCategoryRequest $request, int $id)
    {
        $expenseCategory = ExpenseCategory::query()
            ->editableBy($request->user())
            ->whereKey($id)
            ->firstOrFail();

        $this->authorize('update', $expenseCategory);

        $expenseCategory->update($request->validated());

        return new ExpenseCategoryResource($expenseCategory);
    }

    #[OA\Delete(
        path: '/api/expense-categories/{id}',
        summary: 'Delete expense category',
        security: [['cookieAuth' => []]],
        parameters: [
            new OA\Parameter(
                name: 'id',
                in: 'path',
                required: true,
                schema: new OA\Schema(type: 'integer', format: 'int64')
            ),
        ],
        responses: [
            new OA\Response(response: 204, description: 'Deleted'),
            new OA\Response(response: 404, description: 'Not found'),
            new OA\Response(response: 422, description: 'Cannot delete because expenses exist'),
            new OA\Response(response: 401, description: 'Unauthorized'),
        ]
    )]
    public function destroy(Request $request, int $id): JsonResponse
    {
        $expenseCategory = ExpenseCategory::query()
            ->editableBy($request->user())
            ->whereKey($id)
            ->firstOrFail();

        $this->authorize('delete', $expenseCategory);

        if ($expenseCategory->expenses()->exists()) {
            return response()->json([
                'message' => 'This category has related expenses and cannot be deleted.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $expenseCategory->delete();

        return response()->json([], Response::HTTP_NO_CONTENT);
    }
}
