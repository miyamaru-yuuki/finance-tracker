<?php

namespace App\Http\Requests;

use App\Models\Budget;
use App\Models\ExpenseCategory;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreBudgetRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'month' => ['required', 'date_format:Y-m'],
            'expense_category_id' => [
                'required',
                'integer',
                Rule::exists('expense_categories', 'id')->where('is_active', true),
            ],
            'amount' => ['required', 'integer', 'min:1'],
            'alert_threshold' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ];
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator): void {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            if (! $this->categoryIsVisibleToUser()) {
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

        $data['month'] = $this->normalizedMonth();
        $data['alert_threshold'] = $data['alert_threshold'] ?? 80;
        $data['user_id'] = $this->user()->id;

        return $data;
    }

    private function hasDuplicate(): bool
    {
        return Budget::query()
            ->where('user_id', $this->user()->id)
            ->where('month', $this->normalizedMonth())
            ->where('expense_category_id', $this->integer('expense_category_id'))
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
