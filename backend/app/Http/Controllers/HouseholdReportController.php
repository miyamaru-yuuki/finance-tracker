<?php

namespace App\Http\Controllers;

use App\Http\Requests\HouseholdReportRequest;
use App\Models\Budget;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\Household;
use App\Services\BudgetAlertService;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use OpenApi\Attributes as OA;

#[OA\Tag(name: 'Household Reports')]
class HouseholdReportController extends Controller
{
    #[OA\Get(
        path: '/api/households/{household}/reports/monthly',
        summary: 'Household monthly report',
        tags: ['Household Reports'],
        security: [['cookieAuth' => []]],
        parameters: [
            new OA\Parameter(name: 'household', in: 'path', required: true, schema: new OA\Schema(type: 'integer', format: 'int64')),
            new OA\Parameter(name: 'month', in: 'query', required: true, schema: new OA\Schema(type: 'string', example: '2026-06')),
        ],
        responses: [
            new OA\Response(response: 200, description: 'Monthly household report'),
            new OA\Response(response: 403, description: 'Forbidden'),
            new OA\Response(response: 422, description: 'Validation error'),
        ]
    )]
    public function monthly(HouseholdReportRequest $request, Household $household, BudgetAlertService $budgetAlertService): JsonResponse
    {
        $this->authorize('viewReports', $household);
        $month = $request->validated('month');
        [$start, $end] = $this->monthRange($month);
        $baseQuery = $this->baseExpenseQuery($household, $start, $end);

        $total = $baseQuery->clone()
            ->selectRaw('COALESCE(SUM(amount),0) as total_amount, COUNT(*) as total_count')
            ->first();

        return response()->json([
            'data' => [
                'month' => $month,
                'household_id' => $household->id,
                'total_amount' => (int) ($total->total_amount ?? 0),
                'count' => (int) ($total->total_count ?? 0),
                'budget_comparison' => $this->budgetComparison($request->user(), $household, $month, $start, $end, $budgetAlertService),
            ],
        ]);
    }

    #[OA\Get(
        path: '/api/households/{household}/reports/categories',
        summary: 'Household category report',
        tags: ['Household Reports'],
        security: [['cookieAuth' => []]],
        parameters: [
            new OA\Parameter(name: 'household', in: 'path', required: true, schema: new OA\Schema(type: 'integer', format: 'int64')),
            new OA\Parameter(name: 'month', in: 'query', required: true, schema: new OA\Schema(type: 'string', example: '2026-06')),
        ],
        responses: [
            new OA\Response(response: 200, description: 'Category household report'),
            new OA\Response(response: 403, description: 'Forbidden'),
            new OA\Response(response: 422, description: 'Validation error'),
        ]
    )]
    public function categories(HouseholdReportRequest $request, Household $household): JsonResponse
    {
        $this->authorize('viewReports', $household);
        $month = $request->validated('month');
        [$start, $end] = $this->monthRange($month);

        $rows = $this->baseExpenseQuery($household, $start, $end)
            ->join('expense_categories', 'expenses.expense_category_id', '=', 'expense_categories.id')
            ->selectRaw('expenses.expense_category_id as category_id, expense_categories.name as category_name, SUM(expenses.amount) as amount, COUNT(*) as count')
            ->groupBy('expenses.expense_category_id', 'expense_categories.name')
            ->orderByDesc('amount')
            ->get();

        return response()->json([
            'data' => [
                'month' => $month,
                'household_id' => $household->id,
                'by_category' => $rows,
            ],
        ]);
    }

    #[OA\Get(
        path: '/api/households/{household}/reports/members',
        summary: 'Household member report',
        tags: ['Household Reports'],
        security: [['cookieAuth' => []]],
        parameters: [
            new OA\Parameter(name: 'household', in: 'path', required: true, schema: new OA\Schema(type: 'integer', format: 'int64')),
            new OA\Parameter(name: 'month', in: 'query', required: true, schema: new OA\Schema(type: 'string', example: '2026-06')),
        ],
        responses: [
            new OA\Response(response: 200, description: 'Member household report'),
            new OA\Response(response: 403, description: 'Forbidden'),
            new OA\Response(response: 422, description: 'Validation error'),
        ]
    )]
    public function members(HouseholdReportRequest $request, Household $household): JsonResponse
    {
        $this->authorize('viewReports', $household);
        $month = $request->validated('month');
        [$start, $end] = $this->monthRange($month);

        $rows = $this->baseExpenseQuery($household, $start, $end)
            ->join('users', 'expenses.user_id', '=', 'users.id')
            ->selectRaw('expenses.user_id, users.name, users.email, SUM(expenses.amount) as amount, COUNT(*) as count')
            ->groupBy('expenses.user_id', 'users.name', 'users.email')
            ->orderByDesc('amount')
            ->get();

        return response()->json([
            'data' => [
                'month' => $month,
                'household_id' => $household->id,
                'by_member' => $rows,
            ],
        ]);
    }

    private function monthRange(string $month): array
    {
        $start = CarbonImmutable::createFromFormat('Y-m-d', "{$month}-01", config('app.timezone'))->startOfMonth();

        return [$start, $start->endOfMonth()];
    }

    private function baseExpenseQuery(Household $household, CarbonImmutable $start, CarbonImmutable $end)
    {
        return Expense::query()
            ->where('expenses.household_id', $household->id)
            ->whereBetween('expenses.spent_on', [$start->toDateString(), $end->toDateString()]);
    }

    private function budgetComparison($user, Household $household, string $month, CarbonImmutable $start, CarbonImmutable $end, BudgetAlertService $budgetAlertService): array
    {
        $monthDate = "{$month}-01";
        $spentByCategory = $this->baseExpenseQuery($household, $start, $end)
            ->selectRaw('expense_category_id, COALESCE(SUM(amount), 0) as spent_amount')
            ->groupBy('expense_category_id')
            ->pluck('spent_amount', 'expense_category_id');

        $budgetsByCategory = Budget::query()
            ->where('household_id', $household->id)
            ->where('month', $monthDate)
            ->get()
            ->keyBy('expense_category_id');

        $visibleCategories = ExpenseCategory::query()
            ->whereIn('id', $spentByCategory->keys()->merge($budgetsByCategory->keys())->unique())
            ->get()
            ->keyBy('id');

        return $spentByCategory
            ->keys()
            ->merge($budgetsByCategory->keys())
            ->unique()
            ->filter(fn ($categoryId) => $visibleCategories->has($categoryId))
            ->map(function ($categoryId) use ($visibleCategories, $spentByCategory, $budgetsByCategory, $budgetAlertService): array {
                $category = $visibleCategories->get($categoryId);
                $budget = $budgetsByCategory->get($categoryId);
                $budgetAmount = $budget ? (int) $budget->amount : null;
                $spentAmount = (int) ($spentByCategory->get($categoryId) ?? 0);
                $usageRate = $budgetAmount !== null && $budgetAmount > 0 ? round(($spentAmount / $budgetAmount) * 100, 1) : null;

                return [
                    'category_id' => (int) $categoryId,
                    'category_name' => $category->name,
                    'budget_amount' => $budgetAmount,
                    'spent_amount' => $spentAmount,
                    'remaining_amount' => $budgetAmount !== null ? $budgetAmount - $spentAmount : null,
                    'usage_rate' => $usageRate,
                    'alert_level' => $budgetAlertService->alertLevel($usageRate, $budget ? (int) $budget->alert_threshold : 80),
                ];
            })
            ->values()
            ->all();
    }
}
