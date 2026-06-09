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
            ->when($request->filled('month'), fn ($query) => $query->where('month', $request->query('month').'-01'))
            ->orderByDesc('month')
            ->orderBy('expense_category_id')
            ->get();

        return BudgetResource::collection($budgets);
    }

    public function show(Budget $budget)
    {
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
        $budget->update($request->validated());

        return new BudgetResource($budget->refresh()->load('expenseCategory'));
    }

    public function destroy(Budget $budget): Response
    {
        $budget->delete();

        return response()->noContent();
    }
}
