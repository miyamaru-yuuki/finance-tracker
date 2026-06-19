<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Carbon;

class BudgetResource extends JsonResource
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
            'household_id' => $this->household_id,
            'month' => Carbon::parse($this->month)->format('Y-m'),
            'expense_category_id' => $this->expense_category_id,
            'category' => new ExpenseCategoryResource($this->whenLoaded('expenseCategory')),
            'amount' => $this->amount,
            'alert_threshold' => $this->alert_threshold,
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
