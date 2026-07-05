import { ExpensesClient } from "./ExpensesClient";
import { requireCurrentUser } from "../../../lib/server-auth";
import { listApprovalQueue, listExpenseCategories, listExpenses } from "../../../lib/server-api";

type SearchParams = Record<string, string | string[] | undefined>;

function firstParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function positiveInt(value: string, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function optionalPositiveInt(value: string): number | undefined {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function errorMessage(error: { message: string } | undefined, fallback: string): string | null {
  return error ? (error.message || fallback) : null;
}

export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await requireCurrentUser();
  const params = await searchParams;
  const initialPage = positiveInt(firstParam(params.page), 1);
  const initialFilters = {
    q: firstParam(params.q),
    from: firstParam(params.from),
    to: firstParam(params.to),
    category_id: firstParam(params.category_id),
  };

  const expenseParams = {
    page: initialPage,
    q: initialFilters.q || undefined,
    from: initialFilters.from || undefined,
    to: initialFilters.to || undefined,
    category_id: optionalPositiveInt(initialFilters.category_id),
  };

  const [expensesRes, categoriesRes, approvalQueueRes] = await Promise.all([
    listExpenses(expenseParams),
    listExpenseCategories(),
    user.is_admin
      ? listApprovalQueue({
          status: "submitted",
          sort: "spent_at",
          order: "desc",
        })
      : Promise.resolve({ data: undefined, error: undefined }),
  ]);

  const categories = (categoriesRes.data ?? []).slice().sort((a, b) => {
    if (a.sort_order === b.sort_order) return a.name.localeCompare(b.name, "ja");
    return a.sort_order - b.sort_order;
  });

  return (
    <ExpensesClient
      key={`${initialPage}:${initialFilters.q}:${initialFilters.from}:${initialFilters.to}:${initialFilters.category_id}`}
      initialExpenses={expensesRes.data?.data ?? []}
      initialApprovalQueue={approvalQueueRes.data?.data ?? []}
      initialCategories={categories}
      initialMeta={expensesRes.data?.meta ?? null}
      initialFilters={initialFilters}
      initialPage={initialPage}
      initialExpensesError={errorMessage(expensesRes.error, "一覧の取得に失敗しました")}
      initialCategoriesError={errorMessage(categoriesRes.error, "カテゴリの取得に失敗しました")}
      initialApprovalQueueError={errorMessage(approvalQueueRes.error, "承認待ち一覧の取得に失敗しました")}
    />
  );
}
