<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateHouseholdRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'name' => [
                'required',
                'string',
                'max:100',
                Rule::unique('households', 'name')
                    ->where(fn ($query) => $query->where('created_by', $this->route('household')->created_by))
                    ->ignore($this->route('household')->id),
            ],
        ];
    }
}
