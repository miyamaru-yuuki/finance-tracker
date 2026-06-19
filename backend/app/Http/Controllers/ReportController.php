<?php

namespace App\Http\Controllers;

use App\Http\Requests\ReportBudgetSummaryRequest;
use App\Http\Requests\ReportSummaryRequest;
use App\Models\Budget;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Services\BudgetAlertService;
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
        $user = $request->user();
        $month = $request->input('month');
        $categoryId = $request->input('category_id');

        $householdId = $user->activeHouseholdId();

        // Validate category visibility for personal users. Household users can
        // aggregate categories used by other household members.
        if (! empty($categoryId)) {
            $categoryQuery = ExpenseCategory::query()->whereKey($categoryId);
            if ($householdId === null) {
                $categoryQuery->visibleTo($request->user());
            }
            $categoryQuery->firstOrFail();
        }

        $start = CarbonImmutable::createFromFormat('Y-m-d', "{$month}-01", config('app.timezone'))->startOfMonth();
        $end = $start->endOfMonth();

        $baseQuery = $this->scopedExpenseQuery($user)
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

        $byMember = $baseQuery->clone()
            ->join('users', 'expenses.user_id', '=', 'users.id')
            ->selectRaw('expenses.user_id, users.name, users.email, SUM(expenses.amount) as amount, COUNT(*) as count')
            ->groupBy('expenses.user_id', 'users.name', 'users.email')
            ->orderByDesc('amount')
            ->get();

        return response()->json([
            'data' => [
                'month' => $month,
                'household_id' => $user->activeHouseholdId(),
                'total_amount' => (int) ($total->total_amount ?? 0),
                'count' => (int) ($total->total_count ?? 0),
                'by_category' => $byCategory,
                'by_member' => $byMember,
                'daily' => $daily,
            ],
        ]);
    }

    public function budgetSummary(ReportBudgetSummaryRequest $request, BudgetAlertService $budgetAlertService): JsonResponse
    {
        $user = $request->user();
        $month = $request->input('month');
        $monthDate = "{$month}-01";

        $start = CarbonImmutable::createFromFormat('Y-m-d', $monthDate, config('app.timezone'))->startOfMonth();
        $end = $start->endOfMonth();

        $visibleCategories = ExpenseCategory::query()
            ->visibleTo($user)
            ->get()
            ->keyBy('id');

        $householdId = $user->activeHouseholdId();

        $spentByCategory = $this->scopedExpenseQuery($user)
            ->whereBetween('expenses.spent_on', [$start->toDateString(), $end->toDateString()])
            ->selectRaw('expense_category_id, COALESCE(SUM(amount), 0) as spent_amount')
            ->groupBy('expense_category_id')
            ->pluck('spent_amount', 'expense_category_id');

        $budgetsByCategory = Budget::query()
            ->where('month', $monthDate)
            ->when(
                $householdId !== null,
                fn ($query) => $query->where('household_id', $householdId),
                fn ($query) => $query->where('user_id', $user->id)->whereNull('household_id')
            )
            ->get()
            ->keyBy('expense_category_id');

        $visibleCategories = $householdId !== null
            ? ExpenseCategory::query()
                ->whereIn('id', $spentByCategory->keys()->merge($budgetsByCategory->keys())->unique())
                ->get()
                ->keyBy('id')
            : $visibleCategories;

        $categoryIds = $spentByCategory
            ->keys()
            ->merge($budgetsByCategory->keys())
            ->unique()
            ->filter(fn ($categoryId) => $visibleCategories->has($categoryId))
            ->values();

        $rows = $categoryIds
            ->map(function ($categoryId) use ($visibleCategories, $spentByCategory, $budgetsByCategory, $budgetAlertService): array {
                $category = $visibleCategories->get($categoryId);
                $budget = $budgetsByCategory->get($categoryId);
                $budgetAmount = $budget ? (int) $budget->amount : null;
                $alertThreshold = $budget ? (int) $budget->alert_threshold : null;
                $spentAmount = (int) ($spentByCategory->get($categoryId) ?? 0);
                $usageRate = $budgetAmount !== null && $budgetAmount > 0
                    ? round(($spentAmount / $budgetAmount) * 100, 1)
                    : null;

                return [
                    'category_id' => (int) $categoryId,
                    'category_name' => $category->name,
                    'budget_amount' => $budgetAmount,
                    'alert_threshold' => $alertThreshold,
                    'spent_amount' => $spentAmount,
                    'remaining_amount' => $budgetAmount !== null ? $budgetAmount - $spentAmount : null,
                    'usage_rate' => $usageRate,
                    'alert_level' => $budgetAlertService->alertLevel($usageRate, $alertThreshold ?? 80),
                ];
            })
            ->sort(function (array $a, array $b): int {
                $priorityCompare = $this->budgetAlertPriority($b['alert_level']) <=> $this->budgetAlertPriority($a['alert_level']);
                if ($priorityCompare !== 0) {
                    return $priorityCompare;
                }

                $usageCompare = ($b['usage_rate'] ?? -1) <=> ($a['usage_rate'] ?? -1);
                if ($usageCompare !== 0) {
                    return $usageCompare;
                }

                return $a['category_name'] <=> $b['category_name'];
            })
            ->values();

        return response()->json([
            'data' => [
                'month' => $month,
                'household_id' => $householdId,
                'over_budget_count' => $rows->where('alert_level', 'danger')->count(),
                'warning_count' => $rows->where('alert_level', 'warning')->count(),
                'by_category' => $rows,
            ],
        ]);
    }

    private function budgetAlertPriority(string $alertLevel): int
    {
        return match ($alertLevel) {
            'danger' => 3,
            'warning' => 2,
            default => 1,
        };
    }

    private function scopedExpenseQuery($user)
    {
        $householdId = $user->activeHouseholdId();

        if ($householdId !== null) {
            return Expense::query()->where('expenses.household_id', $householdId);
        }

        return Expense::query()
            ->where('expenses.user_id', $user->id)
            ->whereNull('expenses.household_id');
    }
}
