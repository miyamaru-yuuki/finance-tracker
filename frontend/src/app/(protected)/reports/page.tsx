import { ReportsClient } from "./ReportsClient";
import { formatLocalMonth } from "../../../lib/date";
import { fetchBudgetSummary, fetchSummary, listExpenseCategories } from "../../../lib/server-api";

type SearchParams = Record<string, string | string[] | undefined>;

function firstParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function isMonth(value: string): boolean {
  return /^\d{4}-\d{2}$/.test(value);
}

function optionalPositiveInt(value: string): number | undefined {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function errorMessage(error: { message: string } | undefined, fallback: string): string | null {
  return error ? (error.message || fallback) : null;
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const monthParam = firstParam(params.month);
  const initialFilters = {
    month: isMonth(monthParam) ? monthParam : formatLocalMonth(),
    category_id: firstParam(params.category_id),
  };
  const categoryId = optionalPositiveInt(initialFilters.category_id);

  const [summaryRes, budgetSummaryRes, categoriesRes] = await Promise.all([
    fetchSummary(initialFilters.month, categoryId),
    fetchBudgetSummary(initialFilters.month),
    listExpenseCategories(),
  ]);

  const categories = (categoriesRes.data ?? []).slice().sort((a, b) => {
    if (a.sort_order === b.sort_order) return a.name.localeCompare(b.name, "ja");
    return a.sort_order - b.sort_order;
  });

  return (
    <ReportsClient
      key={`${initialFilters.month}:${initialFilters.category_id}`}
      initialSummary={summaryRes.data ?? null}
      initialBudgetSummary={budgetSummaryRes.data ?? null}
      initialCategories={categories}
      initialFilters={initialFilters}
      initialSummaryError={errorMessage(summaryRes.error, "レポートを取得できませんでした")}
      initialBudgetSummaryError={errorMessage(budgetSummaryRes.error, "予算比較を取得できませんでした")}
      initialCategoriesError={errorMessage(categoriesRes.error, "カテゴリを取得できませんでした")}
    />
  );
}
