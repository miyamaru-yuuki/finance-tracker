import { CategoriesClient } from "./CategoriesClient";
import { listExpenseCategories } from "../../../lib/server-api";

function errorMessage(error: { message: string } | undefined, fallback: string): string | null {
  return error ? (error.message || fallback) : null;
}

export default async function CategoriesPage() {
  const categoriesRes = await listExpenseCategories();
  const categories = (categoriesRes.data ?? []).slice().sort((a, b) => {
    if (a.sort_order === b.sort_order) return a.name.localeCompare(b.name, "ja");
    return a.sort_order - b.sort_order;
  });

  return (
    <CategoriesClient
      initialCategories={categories}
      initialCategoriesError={errorMessage(categoriesRes.error, "カテゴリの取得に失敗しました")}
    />
  );
}
