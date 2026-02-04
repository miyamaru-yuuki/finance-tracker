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

type ApiError =
  | { status: 404; message: string }
  | { status: 422; errors: ValidationError["errors"] }
  | { status: 401; message: string }
  | { status: number; message: string };

function getXsrfToken(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/XSRF-TOKEN=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

async function apiFetch<T>(
  path: string,
  init?: RequestInit,
): Promise<{ data?: T; error?: ApiError }> {
  const method = (init?.method ?? "GET").toUpperCase();
  const xsrf = method !== "GET" ? getXsrfToken() : null;

  const res = await fetch(`${apiBase}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(xsrf ? { "X-XSRF-TOKEN": xsrf } : {}),
      ...(init?.headers || {}),
    },
    credentials: "include",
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

export async function fetchCsrfCookie() {
  await fetch(`${apiBase}/sanctum/csrf-cookie`, {
    credentials: "include",
  });
}

export async function login(email: string, password: string) {
  await fetchCsrfCookie();
  return apiFetch<{ id: number; email: string; name: string }>("/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function logout() {
  return apiFetch<undefined>("/logout", { method: "POST" });
}

export async function fetchMe() {
  return apiFetch<{ id: number; email: string; name: string }>("/api/me");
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
