<?php

namespace App\Http\Requests;

use App\Models\Budget;
use App\Models\ExpenseCategory;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;

class UpdateBudgetRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'month' => ['sometimes', 'required', 'date_format:Y-m'],
            'expense_category_id' => [
                'sometimes',
                'required',
                'integer',
                Rule::exists('expense_categories', 'id')->where('is_active', true),
            ],
            'amount' => ['sometimes', 'required', 'integer', 'min:1'],
            'alert_threshold' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ];
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator): void {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            if ($this->has('expense_category_id') && ! $this->categoryIsVisibleToUser()) {
                $validator->errors()->add('expense_category_id', 'The selected expense category is invalid.');

                return;
            }

            if ($this->hasDuplicate()) {
                $validator->errors()->add('expense_category_id', 'A budget already exists for this month and category.');
            }
        });
    }

    public function validated($key = null, $default = null): mixed
    {
        $data = parent::validated($key, $default);

        if ($key !== null) {
            return $data;
        }

        if (array_key_exists('month', $data)) {
            $data['month'] = $this->normalizedMonth();
        }

        return $data;
    }

    private function hasDuplicate(): bool
    {
        $budget = $this->route('budget');

        if (! $budget instanceof Budget) {
            return false;
        }

        $month = $this->has('month') ? $this->normalizedMonth() : Carbon::parse($budget->month)->format('Y-m-d');
        $categoryId = $this->has('expense_category_id')
            ? $this->integer('expense_category_id')
            : $budget->expense_category_id;

        return Budget::query()
            ->where('month', $month)
            ->where('expense_category_id', $categoryId)
            ->when(
                $budget->household_id !== null,
                fn ($query) => $query->where('household_id', $budget->household_id),
                fn ($query) => $query->where('user_id', $budget->user_id)->whereNull('household_id')
            )
            ->whereKeyNot($budget->id)
            ->exists();
    }

    private function categoryIsVisibleToUser(): bool
    {
        return ExpenseCategory::query()
            ->whereKey($this->integer('expense_category_id'))
            ->visibleTo($this->user())
            ->where('is_active', true)
            ->exists();
    }

    private function normalizedMonth(): string
    {
        return $this->input('month').'-01';
    }
}
