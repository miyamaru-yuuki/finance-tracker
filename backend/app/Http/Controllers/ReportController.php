<?php

namespace App\Http\Controllers;

use App\Http\Requests\ReportSummaryRequest;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use OpenApi\Attributes as OA;

#[OA\Tag(name: 'Reports')]
class ReportController extends Controller
{
    #[OA\Get(
        path: '/api/reports/summary',
        summary: 'Monthly summary of expenses',
        security: [['cookieAuth' => []]],
        parameters: [
            new OA\Parameter(name: 'month', in: 'query', required: true, schema: new OA\Schema(type: 'string', format: 'date', example: '2026-02')),
            new OA\Parameter(name: 'category_id', in: 'query', required: false, schema: new OA\Schema(type: 'integer', format: 'int64')),
        ],
        responses: [
            new OA\Response(
                response: 200,
                description: 'Summary data',
                content: new OA\JsonContent(
                    properties: [
                        new OA\Property(
                            property: 'data',
                            properties: [
                                new OA\Property(property: 'month', type: 'string'),
                                new OA\Property(property: 'total_amount', type: 'integer'),
                                new OA\Property(property: 'count', type: 'integer'),
                                new OA\Property(
                                    property: 'by_category',
                                    type: 'array',
                                    items: new OA\Items(properties: [
                                        new OA\Property(property: 'category_id', type: 'integer'),
                                        new OA\Property(property: 'category_name', type: 'string'),
                                        new OA\Property(property: 'amount', type: 'integer'),
                                        new OA\Property(property: 'count', type: 'integer'),
                                    ])
                                ),
                                new OA\Property(
                                    property: 'daily',
                                    type: 'array',
                                    items: new OA\Items(properties: [
                                        new OA\Property(property: 'date', type: 'string', format: 'date'),
                                        new OA\Property(property: 'amount', type: 'integer'),
                                        new OA\Property(property: 'count', type: 'integer'),
                                    ])
                                ),
                            ],
                            type: 'object'
                        ),
                    ]
                )
            ),
            new OA\Response(response: 401, description: 'Unauthorized'),
            new OA\Response(response: 422, description: 'Validation error'),
            new OA\Response(response: 404, description: 'Category not found'),
        ]
    )]
    public function summary(ReportSummaryRequest $request): JsonResponse
    {
        $userId = $request->user()->id;
        $month = $request->input('month');
        $categoryId = $request->input('category_id');

        // Validate category ownership if provided
        if (! empty($categoryId)) {
            ExpenseCategory::query()
                ->whereKey($categoryId)
                ->visibleTo($request->user())
                ->firstOrFail();
        }

        $start = CarbonImmutable::createFromFormat('Y-m-d', "{$month}-01", config('app.timezone'))->startOfMonth();
        $end = $start->endOfMonth();

        $baseQuery = Expense::query()
            ->where('expenses.user_id', $userId)
            ->whereBetween('expenses.spent_on', [$start->toDateString(), $end->toDateString()]);

        if (! empty($categoryId)) {
            $baseQuery->where('expense_category_id', $categoryId);
        }

        $total = $baseQuery->clone()
            ->selectRaw('COALESCE(SUM(amount),0) as total_amount, COUNT(*) as total_count')
            ->first();

        $byCategory = $baseQuery->clone()
            ->join('expense_categories', 'expenses.expense_category_id', '=', 'expense_categories.id')
            ->selectRaw('expenses.expense_category_id as category_id, expense_categories.name as category_name, SUM(expenses.amount) as amount, COUNT(*) as count')
            ->groupBy('expenses.expense_category_id', 'expense_categories.name')
            ->orderByDesc('amount')
            ->get();

        $daily = $baseQuery->clone()
            ->selectRaw('date(expenses.spent_on) as date, SUM(expenses.amount) as amount, COUNT(*) as count')
            ->groupBy(DB::raw('date(expenses.spent_on)'))
            ->orderBy('date')
            ->get();

        return response()->json([
            'data' => [
                'month' => $month,
                'total_amount' => (int) ($total->total_amount ?? 0),
                'count' => (int) ($total->total_count ?? 0),
                'by_category' => $byCategory,
                'daily' => $daily,
            ],
        ]);
    }
}
