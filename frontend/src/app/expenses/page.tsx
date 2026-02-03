"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Badge,
  Button,
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Input,
  Label,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
  useToast,
} from "./ui-kit";
import { Expense, ExpenseCategory, ValidationError } from "../../lib/api-types";
import {
  createExpense,
  deleteExpense,
  listExpenseCategories,
  listExpenses,
  updateExpense,
} from "../../lib/api";

type Errors = ValidationError["errors"] | undefined;

const today = () => new Date().toISOString().slice(0, 10);

export default function ExpensesPage() {
  const { addToast } = useToast();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [loading, setLoading] = useState(true);
  const [createErrors, setCreateErrors] = useState<Errors>({});
  const [editErrors, setEditErrors] = useState<Errors>({});
  const [createForm, setCreateForm] = useState({
    spent_at: today(),
    amount: "",
    expense_category_id: "",
    memo: "",
  });
  const [editForm, setEditForm] = useState({
    spent_at: today(),
    amount: "",
    expense_category_id: "",
    memo: "",
  });
  const [editing, setEditing] = useState<Expense | null>(null);
  const [editOpen, setEditOpen] = useState(false);

  const fetchExpenses = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await listExpenses();
      if (error) throw new Error(error.message ?? "一覧取得に失敗しました");
      setExpenses(data ?? []);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "一覧の取得に失敗しました";
      addToast({ variant: "destructive", title: "取得エラー", description: message });
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    fetchExpenses();
  }, [fetchExpenses]);

  const fetchCategories = useCallback(async () => {
    setLoadingCategories(true);
    try {
      const { data, error } = await listExpenseCategories();
      if (error) throw new Error(error.message ?? "カテゴリの取得に失敗しました");
      setCategories(data ?? []);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "カテゴリの取得に失敗しました";
      addToast({ variant: "destructive", title: "取得エラー", description: message });
    } finally {
      setLoadingCategories(false);
    }
  }, [addToast]);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  useEffect(() => {
    if (categories.length === 0) return;
    setCreateForm((prev) => ({
      ...prev,
      expense_category_id: prev.expense_category_id || String(categories[0].id),
    }));
  }, [categories]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateErrors({});
    const missing: Record<string, string[]> = {};
    if (!createForm.spent_at) missing.spent_at = ["必須項目です"];
    if (!createForm.amount) missing.amount = ["必須項目です"];
    if (!createForm.expense_category_id) missing.expense_category_id = ["必須項目です"];
    if (Object.keys(missing).length > 0) {
      setCreateErrors(missing);
      addToast({ variant: "destructive", title: "入力エラー", description: "必須項目を入力してください" });
      return;
    }
    const payload = {
      spent_at: createForm.spent_at,
      amount: Number(createForm.amount),
      expense_category_id: Number(createForm.expense_category_id),
      memo: createForm.memo || null,
    };

    const { error } = await createExpense(payload);

    if (error?.status === 422) {
      setCreateErrors(error.errors);
      addToast({ variant: "destructive", title: "入力エラー", description: "内容を確認してください" });
      return;
    }
    if (error) {
      addToast({ variant: "destructive", title: "作成失敗", description: `code ${error.status}` });
      return;
    }

    setCreateForm({
      spent_at: today(),
      amount: "",
      expense_category_id: categories[0]?.id ? String(categories[0].id) : "",
      memo: "",
    });
    await fetchExpenses();
    addToast({ title: "追加しました" });
  };

  const openEdit = (expense: Expense) => {
    setEditing(expense);
    setEditForm({
      spent_at: expense.spent_at,
      amount: String(expense.amount),
      expense_category_id: String(expense.expense_category_id),
      memo: expense.memo ?? "",
    });
    setEditErrors({});
    setEditOpen(true);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setEditErrors({});
    const missing: Record<string, string[]> = {};
    if (!editForm.spent_at) missing.spent_at = ["必須項目です"];
    if (!editForm.amount) missing.amount = ["必須項目です"];
    if (!editForm.expense_category_id) missing.expense_category_id = ["必須項目です"];
    if (Object.keys(missing).length > 0) {
      setEditErrors(missing);
      addToast({ variant: "destructive", title: "入力エラー", description: "必須項目を入力してください" });
      return;
    }
    const payload = {
      spent_at: editForm.spent_at,
      amount: Number(editForm.amount),
      expense_category_id: Number(editForm.expense_category_id),
      memo: editForm.memo || null,
    };

    const { error } = await updateExpense(editing.id, payload);

    if (error?.status === 422) {
      setEditErrors(error.errors);
      addToast({ variant: "destructive", title: "入力エラー", description: "内容を確認してください" });
      return;
    }
    if (error?.status === 404) {
      addToast({ variant: "destructive", title: "更新失敗", description: "対象が見つかりません" });
      return;
    }
    if (error) {
      addToast({ variant: "destructive", title: "更新失敗", description: `code ${error.status}` });
      return;
    }

    await fetchExpenses();
    setEditOpen(false);
    setEditing(null);
    addToast({ title: "更新しました" });
  };

  const handleDelete = async (id: number) => {
    const ok = window.confirm("削除してよいですか？");
    if (!ok) return;

    const { error } = await deleteExpense(id);
    if (error?.status === 404) {
      addToast({ variant: "destructive", title: "削除失敗", description: "対象が見つかりません" });
      return;
    }
    if (error) {
      addToast({ variant: "destructive", title: "削除失敗", description: `code ${error.status}` });
      return;
    }

    setExpenses((prev) => prev.filter((e) => e.id !== id));
    addToast({ title: "削除しました" });
  };

  const fieldError = (errors: Errors, key: string) => errors?.[key]?.[0];

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-slate-50 to-white text-slate-900">
      <main className="mx-auto flex max-w-5xl flex-col gap-10 px-6 py-12">
        <header className="space-y-3">
          <p className="text-sm font-semibold text-slate-500">Laravel API × Next.js × SQLite</p>
          <h1 className="text-3xl font-bold tracking-tight">Expenses Dashboard</h1>
          <p className="text-sm text-slate-600">
            shadcn風のUIで、支出の追加・一覧・編集・削除をシンプルに操作できます。
          </p>
        </header>

        <section className="grid gap-6 lg:grid-cols-[1.1fr,1.3fr]">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold">支出を追加</h2>
            <form className="mt-5 space-y-4" onSubmit={handleCreateSubmit}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Label>
                  支出日
                  <Input
                    type="date"
                    value={createForm.spent_at}
                    onChange={(e) => setCreateForm((p) => ({ ...p, spent_at: e.target.value }))}
                  />
                  {fieldError(createErrors, "spent_at") && (
                    <p className="text-xs text-red-600">{fieldError(createErrors, "spent_at")}</p>
                  )}
                </Label>
                <Label>
                  金額（円）
                  <Input
                    type="number"
                    min={1}
                    value={createForm.amount}
                    onChange={(e) => setCreateForm((p) => ({ ...p, amount: e.target.value }))}
                  />
                  {fieldError(createErrors, "amount") && (
                    <p className="text-xs text-red-600">{fieldError(createErrors, "amount")}</p>
                  )}
                </Label>
              </div>
              <Label>
                カテゴリ
                <select
                  value={createForm.expense_category_id}
                  onChange={(e) => setCreateForm((p) => ({ ...p, expense_category_id: e.target.value }))}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-200"
                  disabled={loadingCategories || categories.length === 0}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                  {categories.length === 0 && <option value="">カテゴリがありません</option>}
                </select>
                {fieldError(createErrors, "expense_category_id") && (
                  <p className="text-xs text-red-600">{fieldError(createErrors, "expense_category_id")}</p>
                )}
              </Label>
              <Label>
                メモ
                <Textarea
                  value={createForm.memo}
                  onChange={(e) => setCreateForm((p) => ({ ...p, memo: e.target.value }))}
                  className="min-h-[80px]"
                />
                {fieldError(createErrors, "memo") && (
                  <p className="text-xs text-red-600">{fieldError(createErrors, "memo")}</p>
                )}
              </Label>
              <Button type="submit" className="w-full" disabled={categories.length === 0 || loadingCategories}>
                {categories.length === 0 ? "カテゴリを作成してください" : "追加する"}
              </Button>
            </form>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold">支出一覧</h2>
                <p className="text-xs text-slate-500">最新順に並びます</p>
              </div>
            </div>
            <div className="p-2">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>カテゴリ</TableHead>
                    <TableHead>日付</TableHead>
                    <TableHead className="text-right">金額</TableHead>
                    <TableHead className="text-right">アクション</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading &&
                    Array.from({ length: 4 }).map((_, i) => (
                      <TableRow key={`sk-${i}`}>
                        <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                        <TableCell><Skeleton className="h-4 w-20" /></TableCell>
                        <TableCell className="text-right"><Skeleton className="ml-auto h-4 w-16" /></TableCell>
                        <TableCell className="text-right"><Skeleton className="ml-auto h-8 w-20" /></TableCell>
                      </TableRow>
                    ))}

                  {!loading && expenses.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={4}>
                        <div className="flex flex-col items-center gap-2 py-6 text-center">
                          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                            𐄂
                          </div>
                          <p className="text-sm font-semibold text-slate-700">データがありません</p>
                          <p className="text-xs text-slate-500">フォームから追加してください。</p>
                        </div>
                      </TableCell>
                    </TableRow>
                  )}

                  {!loading &&
                    expenses.map((expense) => (
                      <TableRow key={expense.id}>
                        <TableCell className="space-y-1">
                          <Badge>{expense.category?.name ?? "未分類"}</Badge>
                          <p className="text-xs text-slate-500">
                            {expense.memo ?? "—"}
                          </p>
                        </TableCell>
                        <TableCell className="text-sm text-slate-700">
                          {new Intl.DateTimeFormat("ja-JP", { dateStyle: "medium" }).format(
                            new Date(expense.spent_at),
                          )}
                        </TableCell>
                        <TableCell className="text-right text-base font-bold text-emerald-600">
                          ¥{expense.amount.toLocaleString()}
                        </TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger>
                              <Button variant="outline" className="px-3 py-1 text-xs">
                                操作
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onSelect={() => openEdit(expense)}>
                                編集
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                className="text-red-600"
                                onSelect={() => handleDelete(expense.id)}
                              >
                                削除
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </section>
      </main>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogHeader>
          <DialogTitle>支出を編集</DialogTitle>
          <DialogDescription>入力内容を更新します。</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={handleEditSubmit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Label>
              支出日
              <Input
                type="date"
                value={editForm.spent_at}
                onChange={(e) => setEditForm((p) => ({ ...p, spent_at: e.target.value }))}
              />
              {fieldError(editErrors, "spent_at") && (
                <p className="text-xs text-red-600">{fieldError(editErrors, "spent_at")}</p>
              )}
            </Label>
            <Label>
              金額（円）
              <Input
                type="number"
                min={1}
                value={editForm.amount}
                onChange={(e) => setEditForm((p) => ({ ...p, amount: e.target.value }))}
              />
              {fieldError(editErrors, "amount") && (
                <p className="text-xs text-red-600">{fieldError(editErrors, "amount")}</p>
              )}
            </Label>
          </div>
          <Label>
            カテゴリ
            <select
              value={editForm.expense_category_id}
              onChange={(e) => setEditForm((p) => ({ ...p, expense_category_id: e.target.value }))}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-200"
              disabled={loadingCategories || categories.length === 0}
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              {categories.length === 0 && <option value="">カテゴリがありません</option>}
            </select>
            {fieldError(editErrors, "expense_category_id") && (
              <p className="text-xs text-red-600">{fieldError(editErrors, "expense_category_id")}</p>
            )}
          </Label>
          <Label>
            メモ
            <Textarea
              value={editForm.memo}
              onChange={(e) => setEditForm((p) => ({ ...p, memo: e.target.value }))}
              className="min-h-[80px]"
            />
            {fieldError(editErrors, "memo") && (
              <p className="text-xs text-red-600">{fieldError(editErrors, "memo")}</p>
            )}
          </Label>
          <DialogFooter>
            <Button variant="outline" type="button" onClick={() => setEditOpen(false)}>
              キャンセル
            </Button>
            <Button type="submit">更新する</Button>
          </DialogFooter>
        </form>
      </Dialog>
    </div>
  );
}
