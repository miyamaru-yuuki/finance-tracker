import "server-only";

import type { Budget } from "../api";
import { serverApiFetch } from "./client";

export async function listBudgets(month?: string) {
  const search = new URLSearchParams();
  if (month) search.set("month", month);
  const qs = search.toString();

  return serverApiFetch<Budget[]>(qs ? `/api/budgets?${qs}` : "/api/budgets");
}
