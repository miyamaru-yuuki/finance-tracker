import {
  Expense,
  ExpenseCategory,
  ExpenseCategoryCreateRequest,
  ExpenseCategoryUpdateRequest,
  ExpenseCreateRequest,
  ExpenseUpdateRequest,
  Household,
  HouseholdInvitation,
  HouseholdMember,
  ValidationError,
} from "./api-types";

function isLocalDevHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1";
}

function resolveApiBase(): string {
  const configuredBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

  if (typeof window === "undefined") {
    return configuredBase.replace(/\/$/, "");
  }

  const normalizedBase = new URL(configuredBase, window.location.origin);
  const currentHost = window.location.hostname;

  // Keep frontend and backend on the same local hostname so the XSRF cookie
  // remains readable from the browser when switching between localhost/127.0.0.1.
  if (isLocalDevHost(normalizedBase.hostname) && isLocalDevHost(currentHost)) {
    normalizedBase.hostname = currentHost;
  }

  return normalizedBase.toString().replace(/\/$/, "");
}

const apiBase = resolveApiBase();
const sessionExpiredEvent = "finance-tracker:session-expired";

export type ApiError =
  | { status: 404; message: string }
  | { status: 422; message: string; errors: ValidationError["errors"] }
  | { status: number; message: string };

type ApiResult<T> =
  | { data?: T; error?: undefined; sessionExpired?: false }
  | { data?: undefined; error: ApiError; sessionExpired?: false }
  | { data?: undefined; error?: undefined; sessionExpired: true };

export type Budget = {
  id: number;
  household_id?: number | null;
  month: string;
  expense_category_id: number;
  category?: ExpenseCategory;
  amount: number;
  alert_threshold: number;
  created_at?: string | null;
  updated_at?: string | null;
};

export type BudgetPayload = {
  month: string;
  expense_category_id: number;
  amount: number;
  alert_threshold?: number;
};

export type BudgetSummaryRow = {
  category_id: number;
  category_name: string;
  budget_amount: number | null;
  alert_threshold: number | null;
  spent_amount: number;
  remaining_amount: number | null;
  usage_rate: number | null;
  alert_level: "normal" | "warning" | "danger";
};

export type BudgetSummary = {
  month: string;
  over_budget_count: number;
  warning_count: number;
  by_category: BudgetSummaryRow[];
};

export type AuditLog = {
  id: number;
  actor: { id: number; name: string; email: string } | null;
  action: string;
  target_type: string;
  target_id: number;
  request_id: string | null;
  path: string | null;
  method: string | null;
  status_code: number | null;
  ip: string | null;
  user_agent: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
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

export type HouseholdMonthlyReport = {
  month: string;
  household_id: number;
  total_amount: number;
  count: number;
  budget_comparison: Array<{
    category_id: number;
    category_name: string;
    budget_amount: number | null;
    spent_amount: number;
    remaining_amount: number | null;
    usage_rate: number | null;
    alert_level: "normal" | "warning" | "danger";
  }>;
};

export type HouseholdCategoryReport = {
  month: string;
  household_id: number;
  by_category: Array<{ category_id: number; category_name: string; amount: number; count: number }>;
};

export type HouseholdMemberReport = {
  month: string;
  household_id: number;
  by_member: Array<{ user_id: number; name: string; email: string; amount: number; count: number }>;
};

function getXsrfToken(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/XSRF-TOKEN=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function notifySessionExpired() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(sessionExpiredEvent));
}

async function apiFetch<T>(
  path: string,
  init?: RequestInit,
): Promise<ApiResult<T>> {
  const method = (init?.method ?? "GET").toUpperCase();

  if (method !== "GET" && !getXsrfToken()) {
    await fetchCsrfCookie();
  }

  const initHeaders = init?.headers;
  const extraHeaders =
    initHeaders instanceof Headers
      ? Object.fromEntries(initHeaders.entries())
      : Array.isArray(initHeaders)
        ? Object.fromEntries(initHeaders)
        : (initHeaders ?? {});

  const buildHeaders = () => {
    const xsrf = method !== "GET" ? getXsrfToken() : null;
    return {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(xsrf ? { "X-XSRF-TOKEN": xsrf } : {}),
      ...extraHeaders,
    };
  };

  const doFetch = () =>
    fetch(`${apiBase}${path}`, {
      ...init,
      credentials: "include",
      headers: buildHeaders(),
    });

  let res = await doFetch();

  if (res.status === 419 && method !== "GET") {
    await fetchCsrfCookie();
    res = await doFetch();
  }

  if (res.status === 204) return { data: undefined as T };

  const json = await res.json().catch(() => ({}));

  if (res.ok) {
    // Paginated responses include meta/links; return whole body in that case
    if (json?.meta || json?.links) {
      return { data: json };
    }
    return { data: json.data ?? json };
  }

  if (res.status === 422) {
    return { error: { status: 422, message: json.message ?? "Validation error", errors: json.errors ?? {} } };
  }

  if (res.status === 404) {
    return { error: { status: 404, message: json.message ?? "Not found" } };
  }
  if (res.status === 401) {
    notifySessionExpired();
    return { sessionExpired: true };
  }
  if (res.status === 419) {
    notifySessionExpired();
    return { sessionExpired: true };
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
  return apiFetch<{ id: number; email: string; name: string; is_admin?: boolean }>("/api/me");
}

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

export async function listExpenses(params: ListExpenseParams = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === undefined || v === null || v === "") return;
    search.set(k, String(v));
  });
  const qs = search.toString();
  const path = qs ? `/api/expenses?${qs}` : "/api/expenses";
  return apiFetch<{
    data: Expense[];
    meta: {
      current_page: number;
      last_page: number;
      per_page: number;
      total: number;
    };
    links: Record<string, string | null>;
  }>(path);
}

export async function createExpense(payload: ExpenseCreateRequest, idempotencyKey?: string) {
  return apiFetch<Expense>("/api/expenses", {
    method: "POST",
    body: JSON.stringify(payload),
    headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
  });
}

export async function submitExpense(id: number, lockVersion: number) {
  return apiFetch<Expense>(`/api/expenses/${id}/submit`, {
    method: "POST",
    body: JSON.stringify({ lock_version: lockVersion }),
  });
}

export async function approveExpense(id: number, lockVersion: number) {
  return apiFetch<Expense>(`/api/expenses/${id}/approve`, {
    method: "POST",
    body: JSON.stringify({ lock_version: lockVersion }),
  });
}

export async function rejectExpense(id: number, lockVersion: number, rejectionReason?: string) {
  return apiFetch<Expense>(`/api/expenses/${id}/reject`, {
    method: "POST",
    body: JSON.stringify({
      lock_version: lockVersion,
      rejection_reason: rejectionReason || null,
    }),
  });
}

export async function listApprovalQueue(params: ListExpenseParams = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === undefined || v === null || v === "") return;
    search.set(k, String(v));
  });
  const qs = search.toString();
  const path = qs ? `/api/expenses/approval-queue?${qs}` : "/api/expenses/approval-queue";
  return apiFetch<{
    data: Expense[];
    meta: {
      current_page: number;
      last_page: number;
      per_page: number;
      total: number;
    };
    links: Record<string, string | null>;
  }>(path);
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

export async function listBudgets(month?: string) {
  const search = new URLSearchParams();
  if (month) search.set("month", month);
  const qs = search.toString();
  return apiFetch<Budget[]>(qs ? `/api/budgets?${qs}` : "/api/budgets");
}

export async function createBudget(payload: BudgetPayload) {
  return apiFetch<Budget>("/api/budgets", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateBudget(id: number, payload: Partial<BudgetPayload>) {
  return apiFetch<Budget>(`/api/budgets/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteBudget(id: number) {
  return apiFetch<undefined>(`/api/budgets/${id}`, { method: "DELETE" });
}

export async function fetchSummary(month: string, categoryId?: number) {
  const search = new URLSearchParams({ month });
  if (categoryId) search.set("category_id", String(categoryId));
  return apiFetch<{
    month: string;
    total_amount: number;
    count: number;
    by_category: Array<{ category_id: number; category_name: string; amount: number; count: number }>;
    daily: Array<{ date: string; amount: number; count: number }>;
  }>(`/api/reports/summary?${search.toString()}`);
}

export async function fetchBudgetSummary(month: string) {
  return apiFetch<BudgetSummary>(`/api/reports/budget-summary?${new URLSearchParams({ month }).toString()}`);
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

export async function createFixedExpenseCategory(payload: ExpenseCategoryCreateRequest) {
  return apiFetch<ExpenseCategory>("/api/admin/expense-categories/fixed", {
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

export async function listAuditLogs(params: AuditLogParams = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === undefined || v === null || v === "") return;
    search.set(k, String(v));
  });
  const qs = search.toString();
  return apiFetch<{
    data: AuditLog[];
    meta: {
      current_page: number;
      last_page: number;
      per_page: number;
      total: number;
    };
    links: Record<string, string | null>;
  }>(qs ? `/api/admin/audit-logs?${qs}` : "/api/admin/audit-logs");
}

export async function listHouseholds() {
  return apiFetch<Household[]>("/api/households");
}

export async function createHousehold(payload: { name: string }) {
  return apiFetch<Household>("/api/households", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchHousehold(id: number) {
  return apiFetch<Household>(`/api/households/${id}`);
}

export async function updateHousehold(id: number, payload: { name: string }) {
  return apiFetch<Household>(`/api/households/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteHousehold(id: number) {
  return apiFetch<undefined>(`/api/households/${id}`, { method: "DELETE" });
}

export async function listHouseholdMembers(id: number) {
  return apiFetch<HouseholdMember[]>(`/api/households/${id}/members`);
}

export async function inviteHouseholdMember(id: number, email: string) {
  return apiFetch<HouseholdInvitation>(`/api/households/${id}/invitations`, {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export async function removeHouseholdMember(householdId: number, memberId: number) {
  return apiFetch<undefined>(`/api/households/${householdId}/members/${memberId}`, { method: "DELETE" });
}

export async function fetchHouseholdInvitation(token: string) {
  return apiFetch<HouseholdInvitation>(`/api/household-invitations/${token}`);
}

export async function acceptHouseholdInvitation(token: string) {
  return apiFetch<Household>(`/api/household-invitations/${token}/accept`, { method: "POST" });
}

export async function listHouseholdExpenses(householdId: number, params: ListExpenseParams = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === undefined || v === null || v === "") return;
    search.set(k, String(v));
  });
  const qs = search.toString();
  return apiFetch<{
    data: Expense[];
    meta: {
      current_page: number;
      last_page: number;
      per_page: number;
      total: number;
    };
    links: Record<string, string | null>;
  }>(qs ? `/api/households/${householdId}/expenses?${qs}` : `/api/households/${householdId}/expenses`);
}

export async function fetchHouseholdMonthlyReport(householdId: number, month: string) {
  return apiFetch<HouseholdMonthlyReport>(
    `/api/households/${householdId}/reports/monthly?${new URLSearchParams({ month }).toString()}`,
  );
}

export async function fetchHouseholdCategoryReport(householdId: number, month: string) {
  return apiFetch<HouseholdCategoryReport>(
    `/api/households/${householdId}/reports/categories?${new URLSearchParams({ month }).toString()}`,
  );
}

export async function fetchHouseholdMemberReport(householdId: number, month: string) {
  return apiFetch<HouseholdMemberReport>(
    `/api/households/${householdId}/reports/members?${new URLSearchParams({ month }).toString()}`,
  );
}
