import "server-only";

import type { ExpenseCategory } from "../api-types";
import { serverApiFetch } from "./client";

export async function listExpenseCategories() {
  return serverApiFetch<ExpenseCategory[]>("/api/expense-categories");
}
