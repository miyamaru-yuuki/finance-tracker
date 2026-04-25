<?php

namespace App\Http\Requests;

use App\Models\Expense;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ListExpensesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'sort' => ['sometimes', Rule::in(['spent_at', 'amount', 'created_at'])],
            'order' => ['sometimes', Rule::in(['asc', 'desc'])],
            'category_id' => ['sometimes', 'integer', 'min:1'],
            'q' => ['sometimes', 'string'],
            'from' => ['sometimes', 'date'],
            'to' => ['sometimes', 'date'],
            'min_amount' => ['sometimes', 'integer', 'min:1'],
            'max_amount' => ['sometimes', 'integer', 'min:1'],
            'status' => ['sometimes', Rule::in([
                Expense::STATUS_DRAFT,
                Expense::STATUS_SUBMITTED,
                Expense::STATUS_APPROVED,
                Expense::STATUS_REJECTED,
            ])],
        ];
    }
}
