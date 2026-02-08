<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateExpenseRequest extends FormRequest
{
    public function authorize(): bool
    {
        $expense = $this->route('expense');

        return $this->user() !== null && $expense?->user_id === $this->user()->id;
    }

    public function rules(): array
    {
        return [
            'lock_version' => ['required', 'integer', 'min:1'],
            'expense_category_id' => [
                'sometimes',
                'required',
                'integer',
                Rule::exists('expense_categories', 'id')
                    ->where('user_id', $this->user()->id)
                    ->where('is_active', true),
            ],
            'spent_at' => ['sometimes', 'required', 'date'],
            'amount' => ['sometimes', 'required', 'integer', 'min:1'],
            'memo' => ['sometimes', 'nullable', 'string', 'max:255'],
        ];
    }
}
