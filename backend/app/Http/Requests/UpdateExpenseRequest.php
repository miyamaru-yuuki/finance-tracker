<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateExpenseRequest extends FormRequest
{
    public function authorize(): bool
    {
        // Ownership is enforced in the controller via assertOwned() to return 404.
        // Keep this gate for authentication only, so we don't leak existence via 403.
        return $this->user() !== null;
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
                    ->where(function ($q): void {
                        $q->whereNull('user_id')
                            ->orWhere('user_id', $this->user()->id);
                    })
                    ->where('is_active', true),
            ],
            'spent_at' => ['sometimes', 'required', 'date'],
            'amount' => ['sometimes', 'required', 'integer', 'min:1'],
            'memo' => ['sometimes', 'nullable', 'string', 'max:255'],
        ];
    }
}
