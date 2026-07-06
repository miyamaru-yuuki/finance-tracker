import "server-only";

import type { BudgetSummary } from "../api";
import { serverApiFetch } from "./client";

export type ReportSummary = {
  month: string;
  total_amount: number;
  count: number;
  by_category: Array<{ category_id: number; category_name: string; amount: number; count: number }>;
  daily: Array<{ date: string; amount: number; count: number }>;
};

export async function fetchSummary(month: string, categoryId?: number) {
  const search = new URLSearchParams({ month });
  if (categoryId) search.set("category_id", String(categoryId));

  return serverApiFetch<ReportSummary>(`/api/reports/summary?${search.toString()}`);
}

export async function fetchBudgetSummary(month: string) {
  return serverApiFetch<BudgetSummary>(`/api/reports/budget-summary?${new URLSearchParams({ month }).toString()}`);
}
