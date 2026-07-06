import "server-only";

import type { Expense } from "../api-types";
import { serverApiFetch } from "./client";
import type { PaginatedResponse } from "./types";

type ListExpenseParams = Partial<{
  page: number;
  per_page: number;
  sort: "spent_at" | "amount" | "created_at";
  order: "asc" | "desc";
  category_id: number;
  q: string;
  from: string;
  to: string;
  min_amount: number;
  max_amount: number;
  status: "draft" | "submitted" | "approved" | "rejected";
}>;

function expenseQuery(params: ListExpenseParams = {}): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    search.set(key, String(value));
  });

  return search.toString();
}

export async function listExpenses(params: ListExpenseParams = {}) {
  const qs = expenseQuery(params);
  return serverApiFetch<PaginatedResponse<Expense>>(qs ? `/api/expenses?${qs}` : "/api/expenses");
}

export async function listApprovalQueue(params: ListExpenseParams = {}) {
  const qs = expenseQuery(params);
  return serverApiFetch<PaginatedResponse<Expense>>(qs ? `/api/expenses/approval-queue?${qs}` : "/api/expenses/approval-queue");
}
