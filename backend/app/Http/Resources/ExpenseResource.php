<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ExpenseResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'spent_at' => $this->spent_on->toDateString(),
            'amount' => $this->amount,
            'expense_category_id' => $this->expense_category_id,
            'category' => new ExpenseCategoryResource($this->whenLoaded('expenseCategory')),
            'memo' => $this->note,
            'lock_version' => $this->lock_version,
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
