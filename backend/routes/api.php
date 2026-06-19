<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\AuditLogController;
use App\Http\Controllers\BudgetController;
use App\Http\Controllers\ExpenseCategoryAdminController;
use App\Http\Controllers\ExpenseCategoryController;
use App\Http\Controllers\ExpenseController;
use App\Http\Controllers\HouseholdController;
use App\Http\Controllers\HouseholdReportController;
use App\Http\Controllers\ReportController;
use Illuminate\Support\Facades\Route;

Route::post('tokens', [AuthController::class, 'token']);

Route::middleware('auth:sanctum')->group(function () {
    Route::get('me', [AuthController::class, 'me']);

    Route::apiResource('expense-categories', ExpenseCategoryController::class)
        ->only(['index', 'show', 'store', 'update', 'destroy']);

    Route::post('admin/expense-categories/fixed', [ExpenseCategoryAdminController::class, 'storeFixed']);
    Route::get('admin/audit-logs', [AuditLogController::class, 'index']);

    Route::get('expenses/approval-queue', [ExpenseController::class, 'approvalQueue']);
    Route::post('expenses/{id}/submit', [ExpenseController::class, 'submit']);
    Route::post('expenses/{id}/approve', [ExpenseController::class, 'approve']);
    Route::post('expenses/{id}/reject', [ExpenseController::class, 'reject']);
    Route::apiResource('expenses', ExpenseController::class);

    Route::apiResource('budgets', BudgetController::class);

    Route::get('reports/summary', [ReportController::class, 'summary']);
    Route::get('reports/budget-summary', [ReportController::class, 'budgetSummary']);

    Route::get('household-invitations/{token}', [HouseholdController::class, 'invitation']);
    Route::post('household-invitations/{token}/accept', [HouseholdController::class, 'acceptInvitation']);
    Route::apiResource('households', HouseholdController::class)->only(['index', 'store', 'show', 'update', 'destroy']);
    Route::get('households/{household}/members', [HouseholdController::class, 'members']);
    Route::delete('households/{household}/members/{member}', [HouseholdController::class, 'removeMember']);
    Route::post('households/{household}/invitations', [HouseholdController::class, 'invite']);
    Route::get('households/{household}/expenses', [HouseholdController::class, 'expenses']);
    Route::get('households/{household}/reports/monthly', [HouseholdReportController::class, 'monthly']);
    Route::get('households/{household}/reports/categories', [HouseholdReportController::class, 'categories']);
    Route::get('households/{household}/reports/members', [HouseholdReportController::class, 'members']);
});
