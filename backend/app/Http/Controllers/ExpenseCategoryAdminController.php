<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreFixedExpenseCategoryRequest;
use App\Http\Resources\ExpenseCategoryResource;
use App\Models\ExpenseCategory;
use App\Services\AuditLogService;
use Illuminate\Http\Response;
use OpenApi\Attributes as OA;

#[OA\Tag(name: 'Expense Categories Admin')]
class ExpenseCategoryAdminController extends Controller
{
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
    public function storeFixed(StoreFixedExpenseCategoryRequest $request, AuditLogService $auditLogService)
    {
        $this->authorize('createFixed', ExpenseCategory::class);

        $category = ExpenseCategory::create(array_merge(
            $request->validated(),
            [
                'user_id' => null,
                'is_active' => true,
            ]
        ));

        $auditLogService->record(
            action: 'category.fixed.created',
            actor: $request->user(),
            request: $request,
            target: $category,
            after: $category->getAttributes(),
        );

        return (new ExpenseCategoryResource($category))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }
}
