<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreBudgetRequest;
use App\Http\Requests\UpdateBudgetRequest;
use App\Http\Resources\BudgetResource;
use App\Models\Budget;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class BudgetController extends Controller
{
    public function index(Request $request)
    {
        $budgets = Budget::query()
            ->with('expenseCategory')
            ->ownedBy($request->user())
            ->when($request->filled('month'), fn ($query) => $query->where('month', $request->query('month').'-01'))
            ->orderByDesc('month')
            ->orderBy('expense_category_id')
            ->get();

        return BudgetResource::collection($budgets);
    }

    public function show(Budget $budget)
    {
        abort_unless($budget->user_id === request()->user()->id, Response::HTTP_NOT_FOUND);

        return new BudgetResource($budget->load('expenseCategory'));
    }

    public function store(StoreBudgetRequest $request)
    {
        $budget = Budget::create($request->validated());

        return (new BudgetResource($budget->load('expenseCategory')))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    public function update(UpdateBudgetRequest $request, Budget $budget)
    {
        abort_unless($budget->user_id === $request->user()->id, Response::HTTP_NOT_FOUND);

        $budget->update($request->validated());

        return new BudgetResource($budget->refresh()->load('expenseCategory'));
    }

    public function destroy(Budget $budget): Response
    {
        abort_unless($budget->user_id === request()->user()->id, Response::HTTP_NOT_FOUND);

        $budget->delete();

        return response()->noContent();
    }
}
