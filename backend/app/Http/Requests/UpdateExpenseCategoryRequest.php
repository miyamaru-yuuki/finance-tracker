<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateExpenseCategoryRequest extends FormRequest
{
    public function authorize(): bool
    {
        $user = $this->user();

        if (! $user) {
            return false;
        }

        $categoryId = $this->route('expense_category') ?? $this->route('id');

        if (! $categoryId) {
            return true;
        }

        return \App\Models\ExpenseCategory::query()
            ->editableBy($user)
            ->whereKey($categoryId)
            ->exists();
    }

    protected function failedAuthorization(): void
    {
        abort(404);
    }

    public function rules(): array
    {
        $categoryId = $this->route('expense_category') ?? $this->route('id');
        $categoryUserId = null;

        if ($categoryId && $this->user()) {
            $categoryUserId = \App\Models\ExpenseCategory::query()
                ->visibleTo($this->user())
                ->whereKey($categoryId)
                ->value('user_id');
        }

        return [
            'name' => ['sometimes', 'required', 'string', 'max:50'],
            'slug' => [
                'sometimes',
                'required',
                'string',
                'max:50',
                'regex:/^[a-z0-9_]+$/',
                Rule::unique('expense_categories', 'slug')
                    ->where(function ($q) use ($categoryUserId): void {
                        if ($categoryUserId === null) {
                            $q->whereNull('user_id');
                        } else {
                            $q->where('user_id', $this->user()->id);
                        }
                    })
                    ->ignore($categoryId),
            ],
            'sort_order' => ['sometimes', 'integer'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
