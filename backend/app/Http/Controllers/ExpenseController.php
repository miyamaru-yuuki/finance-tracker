<?php

namespace App\Http\Controllers;

use App\Models\Expense;
use App\Http\Requests\ExpenseRequest;
use App\Http\Resources\ExpenseResource;
use Illuminate\Http\Response;

class ExpenseController extends Controller
{
    public function index()
    {
        $expenses = Expense::orderByDesc('spent_on')->orderByDesc('created_at')->get();

        return ExpenseResource::collection($expenses);
    }

    public function store(ExpenseRequest $request)
    {
        $expense = Expense::create($request->validated());

        return (new ExpenseResource($expense))->response()->setStatusCode(Response::HTTP_CREATED);
    }

    public function show(Expense $expense)
    {
        return new ExpenseResource($expense);
    }

    public function update(ExpenseRequest $request, Expense $expense)
    {
        $expense->update($request->validated());

        return new ExpenseResource($expense);
    }

    public function destroy(Expense $expense): Response
    {
        $expense->delete();

        return response()->noContent();
    }
}
