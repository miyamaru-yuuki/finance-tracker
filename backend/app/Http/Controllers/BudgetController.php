<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreBudgetRequest;
use App\Http\Requests\UpdateBudgetRequest;
use App\Http\Resources\BudgetResource;
use App\Models\Budget;
use App\Services\AuditLogService;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class BudgetController extends Controller
{
    public function index(Request $request)
    {
        $budgets = Budget::query()
            ->with('expenseCategory')
            ->visibleTo($request->user())
            ->when($request->filled('month'), fn ($query) => $query->where('month', $request->query('month').'-01'))
            ->orderByDesc('month')
            ->orderBy('expense_category_id')
            ->get();

        return BudgetResource::collection($budgets);
    }

    public function show(Budget $budget)
    {
        abort_unless($this->canAccessBudget(request()->user(), $budget), Response::HTTP_NOT_FOUND);

        return new BudgetResource($budget->load('expenseCategory'));
    }

    public function store(StoreBudgetRequest $request, AuditLogService $auditLogService)
    {
        $budget = Budget::create($request->validated());

        $auditLogService->record(
            action: 'budget.created',
            actor: $request->user(),
            request: $request,
            target: $budget,
            after: $budget->getAttributes(),
        );

        return (new BudgetResource($budget->load('expenseCategory')))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    public function update(UpdateBudgetRequest $request, Budget $budget, AuditLogService $auditLogService)
    {
        abort_unless($this->canAccessBudget($request->user(), $budget), Response::HTTP_NOT_FOUND);

        $before = $budget->getAttributes();
        $budget->update($request->validated());

        $auditLogService->record(
            action: 'budget.updated',
            actor: $request->user(),
            request: $request,
            target: $budget,
            before: $before,
            after: $budget->refresh()->getAttributes(),
        );

        return new BudgetResource($budget->refresh()->load('expenseCategory'));
    }

    public function destroy(Request $request, Budget $budget, AuditLogService $auditLogService): Response
    {
        abort_unless($this->canAccessBudget($request->user(), $budget), Response::HTTP_NOT_FOUND);

        $before = $budget->getAttributes();
        $budget->delete();

        $auditLogService->record(
            action: 'budget.deleted',
            actor: $request->user(),
            request: $request,
            target: $budget,
            before: $before,
        );

        return response()->noContent();
    }

    private function canAccessBudget($user, Budget $budget): bool
    {
        $householdId = $user->activeHouseholdId();

        if ($householdId !== null) {
            return $budget->household_id === $householdId;
        }

        return $budget->user_id === $user->id && $budget->household_id === null;
    }
}
