import "server-only";

import { cookies, headers } from "next/headers";
import type { Expense, ExpenseCategory, Household, ValidationError } from "./api-types";
import type { AuditLog, Budget, BudgetSummary } from "./api";

type ApiError =
  | { status: 404; message: string }
  | { status: 422; message: string; errors: ValidationError["errors"] }
  | { status: 401; message: string }
  | { status: number; message: string };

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

type PaginatedExpenses = {
  data: Expense[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
  links: Record<string, string | null>;
};

type AuditLogParams = Partial<{
  page: number;
  per_page: number;
  actor_id: number;
  action: string;
  target_type: string;
  from: string;
  to: string;
}>;

type PaginatedAuditLogs = {
  data: AuditLog[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
  links: Record<string, string | null>;
};

export type ReportSummary = {
  month: string;
  total_amount: number;
  count: number;
  by_category: Array<{ category_id: number; category_name: string; amount: number; count: number }>;
  daily: Array<{ date: string; amount: number; count: number }>;
};

function isLocalDevHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1";
}

async function resolveRequestOrigin(): Promise<string> {
  const requestHeaders = await headers();
  const protocol = requestHeaders.get("x-forwarded-proto") ?? "http";
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");

  if (!host) {
    return "http://localhost:3000";
  }

  return `${protocol}://${host}`;
}

async function resolveServerApiBase(): Promise<string> {
  const configuredBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";
  const frontendOrigin = new URL(await resolveRequestOrigin());
  const normalizedBase = new URL(configuredBase);

  if (isLocalDevHost(normalizedBase.hostname) && isLocalDevHost(frontendOrigin.hostname)) {
    normalizedBase.hostname = frontendOrigin.hostname;
  }

  return normalizedBase.toString().replace(/\/$/, "");
}

async function buildCookieHeader(): Promise<string> {
  return (await cookies())
    .getAll()
    .map(({ name, value }) => `${name}=${value}`)
    .join("; ");
}

async function serverApiFetch<T>(path: string): Promise<{ data?: T; error?: ApiError }> {
  const frontendOrigin = await resolveRequestOrigin();
  const cookieHeader = await buildCookieHeader();

  const response = await fetch(`${await resolveServerApiBase()}${path}`, {
    headers: {
      Accept: "application/json",
      Cookie: cookieHeader,
      Origin: frontendOrigin,
      Referer: `${frontendOrigin}/`,
      "X-Requested-With": "XMLHttpRequest",
    },
    cache: "no-store",
  });

  if (response.status === 204) {
    return { data: undefined as T };
  }

  const json = await response.json().catch(() => ({}));

  if (response.ok) {
    if (json?.meta || json?.links) {
      return { data: json as T };
    }
    return { data: (json.data ?? json) as T };
  }

  if (response.status === 422) {
    return { error: { status: 422, message: json.message ?? "Validation error", errors: json.errors ?? {} } };
  }

  if (response.status === 404) {
    return { error: { status: 404, message: json.message ?? "Not found" } };
  }

  if (response.status === 401) {
    return { error: { status: 401, message: json.message ?? "Unauthorized" } };
  }

  return { error: { status: response.status, message: json.message ?? response.statusText } };
}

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
  return serverApiFetch<PaginatedExpenses>(qs ? `/api/expenses?${qs}` : "/api/expenses");
}

export async function listApprovalQueue(params: ListExpenseParams = {}) {
  const qs = expenseQuery(params);
  return serverApiFetch<PaginatedExpenses>(qs ? `/api/expenses/approval-queue?${qs}` : "/api/expenses/approval-queue");
}

export async function listExpenseCategories() {
  return serverApiFetch<ExpenseCategory[]>("/api/expense-categories");
}

export async function listBudgets(month?: string) {
  const search = new URLSearchParams();
  if (month) search.set("month", month);
  const qs = search.toString();

  return serverApiFetch<Budget[]>(qs ? `/api/budgets?${qs}` : "/api/budgets");
}

export async function listHouseholds() {
  return serverApiFetch<Household[]>("/api/households");
}

export async function listAuditLogs(params: AuditLogParams = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    search.set(key, String(value));
  });
  const qs = search.toString();

  return serverApiFetch<PaginatedAuditLogs>(qs ? `/api/admin/audit-logs?${qs}` : "/api/admin/audit-logs");
}

export async function fetchSummary(month: string, categoryId?: number) {
  const search = new URLSearchParams({ month });
  if (categoryId) search.set("category_id", String(categoryId));

  return serverApiFetch<ReportSummary>(`/api/reports/summary?${search.toString()}`);
}

export async function fetchBudgetSummary(month: string) {
  return serverApiFetch<BudgetSummary>(`/api/reports/budget-summary?${new URLSearchParams({ month }).toString()}`);
}
