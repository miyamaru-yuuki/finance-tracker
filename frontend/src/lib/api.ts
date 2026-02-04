import {
  Expense,
  ExpenseCategory,
  ExpenseCategoryCreateRequest,
  ExpenseCategoryUpdateRequest,
  ExpenseCreateRequest,
  ExpenseUpdateRequest,
  ValidationError,
} from "./api-types";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";
const apiToken = process.env.NEXT_PUBLIC_API_TOKEN;

type ApiError =
  | { status: 404; message: string }
  | { status: 422; errors: ValidationError["errors"] }
  | { status: 401; message: string }
  | { status: number; message: string };

async function apiFetch<T>(
  path: string,
  init?: RequestInit,
): Promise<{ data?: T; error?: ApiError }> {
  const res = await fetch(`${apiBase}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(apiToken ? { Authorization: `Bearer ${apiToken}` } : {}),
      ...(init?.headers || {}),
    },
    ...init,
  });

  if (res.status === 204) return { data: undefined as T };

  const json = await res.json().catch(() => ({}));

  if (res.ok) {
    return { data: json.data ?? json };
  }

  if (res.status === 422) {
    return { error: { status: 422, errors: json.errors ?? {} } };
  }

  if (res.status === 404) {
    return { error: { status: 404, message: json.message ?? "Not found" } };
  }
  if (res.status === 401) {
    return { error: { status: 401, message: json.message ?? "Unauthorized" } };
  }

  return { error: { status: res.status, message: json.message ?? res.statusText } };
}

export async function listExpenses() {
  return apiFetch<Expense[]>("/api/expenses");
}

export async function createExpense(payload: ExpenseCreateRequest) {
  return apiFetch<Expense>("/api/expenses", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateExpense(id: number, payload: ExpenseUpdateRequest) {
  return apiFetch<Expense>(`/api/expenses/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteExpense(id: number) {
  return apiFetch<undefined>(`/api/expenses/${id}`, { method: "DELETE" });
}

export async function listExpenseCategories() {
  return apiFetch<ExpenseCategory[]>("/api/expense-categories");
}

export async function createExpenseCategory(payload: ExpenseCategoryCreateRequest) {
  return apiFetch<ExpenseCategory>("/api/expense-categories", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateExpenseCategory(
  id: number,
  payload: ExpenseCategoryUpdateRequest,
) {
  return apiFetch<ExpenseCategory>(`/api/expense-categories/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteExpenseCategory(id: number) {
  return apiFetch<undefined>(`/api/expense-categories/${id}`, { method: "DELETE" });
}
