"use client";

import { useEffect, useMemo, useState } from "react";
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

type Expense = {
  id: number;
  spent_on: string;
  amount: number;
  category: string;
  note: string | null;
  created_at: string;
  updated_at: string;
};

type Errors = Record<string, string[]>;

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

const today = () => new Date().toISOString().slice(0, 10);

export default function ExpensesPage() {
  const { addToast } = useToast();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [createErrors, setCreateErrors] = useState<Errors>({});
  const [editErrors, setEditErrors] = useState<Errors>({});
  const [createForm, setCreateForm] = useState({
    spent_on: today(),
    amount: "",
    category: "",
    note: "",
  });
  const [editForm, setEditForm] = useState({
    spent_on: today(),
    amount: "",
    category: "",
    note: "",
  });
  const [editing, setEditing] = useState<Expense | null>(null);
  const [editOpen, setEditOpen] = useState(false);

  const isEditing = useMemo(() => editing !== null, [editing]);

  const fetchExpenses = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/api/expenses`, { cache: "no-store" });
      if (!res.ok) throw new Error(`一覧取得に失敗しました (${res.status})`);
      const body = await res.json();
      setExpenses(body.data ?? []);
    } catch (e: any) {
      addToast({ variant: "destructive", title: "取得エラー", description: e.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExpenses();
  }, []);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateErrors({});
    const payload = {
      spent_on: createForm.spent_on,
      amount: Number(createForm.amount),
      category: createForm.category,
      note: createForm.note || null,
    };

    const res = await fetch(`${apiBase}/api/expenses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (res.status === 422) {
      const body = await res.json();
      setCreateErrors(body.errors ?? {});
      addToast({ variant: "destructive", title: "入力エラー", description: "内容を確認してください" });
      return;
    }
    if (!res.ok) {
      addToast({ variant: "destructive", title: "作成失敗", description: `code ${res.status}` });
      return;
    }

    setCreateForm({ spent_on: today(), amount: "", category: "", note: "" });
    await fetchExpenses();
    addToast({ title: "追加しました" });
  };

  const openEdit = (expense: Expense) => {
    setEditing(expense);
    setEditForm({
      spent_on: expense.spent_on,
      amount: String(expense.amount),
      category: expense.category,
      note: expense.note ?? "",
    });
    setEditErrors({});
    setEditOpen(true);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setEditErrors({});
    const payload = {
      spent_on: editForm.spent_on,
      amount: Number(editForm.amount),
      category: editForm.category,
      note: editForm.note || null,
    };

    const res = await fetch(`${apiBase}/api/expenses/${editing.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (res.status === 422) {
      const body = await res.json();
      setEditErrors(body.errors ?? {});
      addToast({ variant: "destructive", title: "入力エラー", description: "内容を確認してください" });
      return;
    }
    if (res.status === 404) {
      addToast({ variant: "destructive", title: "更新失敗", description: "対象が見つかりません" });
      return;
    }
    if (!res.ok) {
      addToast({ variant: "destructive", title: "更新失敗", description: `code ${res.status}` });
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

    const res = await fetch(`${apiBase}/api/expenses/${id}`, { method: "DELETE" });
    if (res.status === 404) {
      addToast({ variant: "destructive", title: "削除失敗", description: "対象が見つかりません" });
      return;
    }
    if (!res.ok) {
      addToast({ variant: "destructive", title: "削除失敗", description: `code ${res.status}` });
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
                    value={createForm.spent_on}
                    onChange={(e) => setCreateForm((p) => ({ ...p, spent_on: e.target.value }))}
                  />
                  {fieldError(createErrors, "spent_on") && (
                    <p className="text-xs text-red-600">{fieldError(createErrors, "spent_on")}</p>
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
                <Input
                  value={createForm.category}
                  onChange={(e) => setCreateForm((p) => ({ ...p, category: e.target.value }))}
                />
                {fieldError(createErrors, "category") && (
                  <p className="text-xs text-red-600">{fieldError(createErrors, "category")}</p>
                )}
              </Label>
              <Label>
                メモ
                <Textarea
                  value={createForm.note}
                  onChange={(e) => setCreateForm((p) => ({ ...p, note: e.target.value }))}
                  className="min-h-[80px]"
                />
                {fieldError(createErrors, "note") && (
                  <p className="text-xs text-red-600">{fieldError(createErrors, "note")}</p>
                )}
              </Label>
              <Button type="submit" className="w-full">追加する</Button>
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
                          <Badge>{expense.category}</Badge>
                          <p className="text-xs text-slate-500">{expense.note ?? "—"}</p>
                        </TableCell>
                        <TableCell className="text-sm text-slate-700">
                          {new Intl.DateTimeFormat("ja-JP", { dateStyle: "medium" }).format(
                            new Date(expense.spent_on),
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
                value={editForm.spent_on}
                onChange={(e) => setEditForm((p) => ({ ...p, spent_on: e.target.value }))}
              />
              {fieldError(editErrors, "spent_on") && (
                <p className="text-xs text-red-600">{fieldError(editErrors, "spent_on")}</p>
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
            <Input
              value={editForm.category}
              onChange={(e) => setEditForm((p) => ({ ...p, category: e.target.value }))}
            />
            {fieldError(editErrors, "category") && (
              <p className="text-xs text-red-600">{fieldError(editErrors, "category")}</p>
            )}
          </Label>
          <Label>
            メモ
            <Textarea
              value={editForm.note}
              onChange={(e) => setEditForm((p) => ({ ...p, note: e.target.value }))}
              className="min-h-[80px]"
            />
            {fieldError(editErrors, "note") && (
              <p className="text-xs text-red-600">{fieldError(editErrors, "note")}</p>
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
