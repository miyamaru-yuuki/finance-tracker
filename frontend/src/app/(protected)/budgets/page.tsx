import { BudgetsClient } from "./BudgetsClient";
import { formatLocalMonth } from "../../../lib/date";
import { listBudgets, listExpenseCategories } from "../../../lib/server-api";

type SearchParams = Record<string, string | string[] | undefined>;

function firstParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function isMonth(value: string): boolean {
  return /^\d{4}-\d{2}$/.test(value);
}

function errorMessage(error: { message: string } | undefined, fallback: string): string | null {
  return error ? (error.message || fallback) : null;
}

export default async function BudgetsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const monthParam = firstParam(params.month);
  const initialMonth = isMonth(monthParam) ? monthParam : formatLocalMonth();

  const [budgetsRes, categoriesRes] = await Promise.all([
    listBudgets(initialMonth),
    listExpenseCategories(),
  ]);

  const categories = (categoriesRes.data ?? []).slice().sort((a, b) => {
    if (a.sort_order === b.sort_order) return a.name.localeCompare(b.name, "ja");
    return a.sort_order - b.sort_order;
  });

  return (
    <BudgetsClient
      key={initialMonth}
      initialMonth={initialMonth}
      initialBudgets={budgetsRes.data ?? []}
      initialCategories={categories}
      initialBudgetsError={errorMessage(budgetsRes.error, "予算を取得できませんでした")}
      initialCategoriesError={errorMessage(categoriesRes.error, "カテゴリを取得できませんでした")}
    />
  );
}
