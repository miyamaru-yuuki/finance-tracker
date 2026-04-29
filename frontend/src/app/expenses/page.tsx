"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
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
  approveExpense,
  createExpense,
  deleteExpense,
  fetchMe,
  listApprovalQueue,
  listExpenseCategories,
  listExpenses,
  rejectExpense,
  submitExpense,
  updateExpense,
} from "../../lib/api";
import { formatLocalDate } from "../../lib/date";

type Errors = ValidationError["errors"] | undefined;

const today = () => formatLocalDate();
const getApiErrorMessage = (error: unknown, fallback: string) =>
  error && typeof error === "object" && "message" in error && typeof error.message === "string"
    ? error.message
    : fallback;

export default function ExpensesPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const [isAdmin, setIsAdmin] = useState(false);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [approvalQueue, setApprovalQueue] = useState<Expense[]>([]);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [activeCategories, setActiveCategories] = useState<ExpenseCategory[]>([]);
  const [authChecked, setAuthChecked] = useState(false);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState<{ current_page: number; last_page: number; per_page: number; total: number } | null>(
    null,
  );
  const [filters, setFilters] = useState({
    q: "",
    from: "",
    to: "",
    category_id: "",
  });
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingApprovalQueue, setLoadingApprovalQueue] = useState(false);
  const [createErrors, setCreateErrors] = useState<Errors>({});
  const [editErrors, setEditErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [processingStatusId, setProcessingStatusId] = useState<number | null>(null);
  const [createForm, setCreateForm] = useState({
    spent_at: today(),
    amount: "",
    expense_category_id: "",
    memo: "",
  });
  const idempotencyKeyRef = useRef<string>(crypto.randomUUID());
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
      const { data, error } = await listExpenses({
        page,
        q: filters.q || undefined,
        from: filters.from || undefined,
        to: filters.to || undefined,
        category_id: filters.category_id ? Number(filters.category_id) : undefined,
      });
      if (error) throw new Error(getApiErrorMessage(error, "一覧取得に失敗しました"));
      setExpenses(data?.data ?? []);
      setMeta(data?.meta ?? null);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "一覧の取得に失敗しました";
      addToast({ variant: "destructive", title: "取得エラー", description: message });
    } finally {
      setLoading(false);
    }
  }, [addToast, filters.category_id, filters.from, filters.q, filters.to, page]);

  const fetchCategories = useCallback(async () => {
    setLoadingCategories(true);
    setCategoriesError(null);
    try {
      const { data, error } = await listExpenseCategories();
      if (error) throw new Error(getApiErrorMessage(error, "カテゴリの取得に失敗しました"));
      const sorted = (data ?? []).slice().sort((a, b) => {
        if (a.sort_order === b.sort_order) return a.name.localeCompare(b.name, "ja");
        return a.sort_order - b.sort_order;
      });
      setCategories(sorted);
      setActiveCategories(sorted.filter((c) => c.is_active));
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "カテゴリの取得に失敗しました";
      addToast({ variant: "destructive", title: "取得エラー", description: message });
      setCategoriesError(message);
    } finally {
      setLoadingCategories(false);
    }
  }, [addToast]);

  const fetchApprovalQueue = useCallback(async () => {
    if (!isAdmin) return;

    setLoadingApprovalQueue(true);
    try {
      const { data, error } = await listApprovalQueue({
        status: "submitted",
        sort: "spent_at",
        order: "desc",
      });
      if (error) throw new Error(getApiErrorMessage(error, "承認待ち一覧の取得に失敗しました"));
      setApprovalQueue(data?.data ?? []);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "承認待ち一覧の取得に失敗しました";
      addToast({ variant: "destructive", title: "取得エラー", description: message });
    } finally {
      setLoadingApprovalQueue(false);
    }
  }, [addToast, isAdmin]);

  useEffect(() => {
    (async () => {
      const { data, error } = await fetchMe();
      if (error?.status === 401) {
        router.replace("/login");
        return;
      }
      setIsAdmin(Boolean(data?.is_admin));
      setAuthChecked(true);
    })();
  }, [router]);

  useEffect(() => {
    if (!authChecked) return;
    fetchExpenses();
    fetchCategories();
    fetchApprovalQueue();
  }, [authChecked, fetchApprovalQueue, fetchCategories, fetchExpenses]);

  const handleFilterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchExpenses();
  };

  const nextPage = () => {
    if (meta && meta.current_page < meta.last_page) {
      setPage((p) => p + 1);
    }
  };

  const prevPage = () => {
    if (meta && meta.current_page > 1) {
      setPage((p) => p - 1);
    }
  };

  useEffect(() => {
    if (activeCategories.length === 0) return;
    setCreateForm((prev) => ({
      ...prev,
      expense_category_id: prev.expense_category_id || String(activeCategories[0].id),
    }));
  }, [activeCategories]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateErrors({});
    const missing: Record<string, string[]> = {};
    if (!createForm.spent_at) missing.spent_at = ["必須項目です"];
    if (!createForm.amount) missing.amount = ["必須項目です"];
    if (!createForm.expense_category_id) missing.expense_category_id = ["必須項目です"];
    const amountNum = Number(createForm.amount);
    if (Number.isNaN(amountNum) || !Number.isFinite(amountNum)) missing.amount = ["数値を入力してください"];
    if (amountNum < 1) missing.amount = ["1以上の金額を入力してください"];
    if (!Number.isInteger(amountNum)) missing.amount = ["整数で入力してください"];
    if (createForm.memo && createForm.memo.length > 255) missing.memo = ["255文字以内で入力してください"];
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

    setSaving(true);
    const { error } = await createExpense(payload, idempotencyKeyRef.current);
    setSaving(false);

    if (error?.status === 422 && "errors" in error) {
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
      expense_category_id: activeCategories[0]?.id ? String(activeCategories[0].id) : "",
      memo: "",
    });
    idempotencyKeyRef.current = crypto.randomUUID();
    await fetchExpenses();
    addToast({ title: "Saved" });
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
    const amountNum = Number(editForm.amount);
    if (Number.isNaN(amountNum) || !Number.isFinite(amountNum)) missing.amount = ["数値を入力してください"];
    if (amountNum < 1) missing.amount = ["1以上の金額を入力してください"];
    if (!Number.isInteger(amountNum)) missing.amount = ["整数で入力してください"];
    if (editForm.memo && editForm.memo.length > 255) missing.memo = ["255文字以内で入力してください"];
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
      lock_version: editing.lock_version,
    };

    setUpdating(true);
    const { error } = await updateExpense(editing.id, payload);
    setUpdating(false);

    if (error?.status === 422 && "errors" in error) {
      setEditErrors(error.errors);
      addToast({ variant: "destructive", title: "入力エラー", description: "内容を確認してください" });
      return;
    }
    if (error?.status === 404) {
      addToast({ variant: "destructive", title: "更新失敗", description: "対象が見つかりません" });
      return;
    }
    if (error?.status === 409) {
      addToast({
        variant: "destructive",
        title: "更新失敗",
        description: "他の更新と競合しました。最新の内容を再読み込みしてください。",
      });
      await fetchExpenses();
      setEditOpen(false);
      setEditing(null);
      return;
    }
    if (error) {
      addToast({ variant: "destructive", title: "更新失敗", description: `code ${error.status}` });
      return;
    }

    await fetchExpenses();
    setEditOpen(false);
    setEditing(null);
    addToast({ title: "Saved" });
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

  const handleSubmitExpense = async (expense: Expense) => {
    setProcessingStatusId(expense.id);
    const { error } = await submitExpense(expense.id, expense.lock_version);
    setProcessingStatusId(null);

    if (error?.status === 409) {
      addToast({
        variant: "destructive",
        title: "申請失敗",
        description: "他の更新と競合しました。最新の内容を再読み込みしてください。",
      });
      await fetchExpenses();
      return;
    }
    if (error) {
      addToast({ variant: "destructive", title: "申請失敗", description: `code ${error.status}` });
      return;
    }

    await fetchExpenses();
    if (isAdmin) await fetchApprovalQueue();
    addToast({ title: "申請しました" });
  };

  const handleApproveExpense = async (expense: Expense) => {
    setProcessingStatusId(expense.id);
    const { error } = await approveExpense(expense.id, expense.lock_version);
    setProcessingStatusId(null);

    if (error?.status === 409) {
      addToast({
        variant: "destructive",
        title: "承認失敗",
        description: "他の更新と競合しました。最新の内容を再読み込みしてください。",
      });
    } else if (error) {
      addToast({ variant: "destructive", title: "承認失敗", description: `code ${error.status}` });
    } else {
      addToast({ title: "承認しました" });
    }

    await fetchExpenses();
    await fetchApprovalQueue();
  };

  const handleRejectExpense = async (expense: Expense) => {
    const reason = window.prompt("却下理由（任意）", expense.rejection_reason ?? "");
    if (reason === null) return;

    setProcessingStatusId(expense.id);
    const { error } = await rejectExpense(expense.id, expense.lock_version, reason);
    setProcessingStatusId(null);

    if (error?.status === 409) {
      addToast({
        variant: "destructive",
        title: "却下失敗",
        description: "他の更新と競合しました。最新の内容を再読み込みしてください。",
      });
    } else if (error) {
      addToast({ variant: "destructive", title: "却下失敗", description: `code ${error.status}` });
    } else {
      addToast({ title: "却下しました" });
    }

    await fetchExpenses();
    await fetchApprovalQueue();
  };

  const fieldError = (errors: Errors, key: string) => errors?.[key]?.[0];
  const canMutateDraft = (expense: Expense) => expense.status === "draft" || expense.status === "rejected";
  const statusLabel = (status: Expense["status"]) =>
    ({
      draft: "下書き",
      submitted: "申請中",
      approved: "承認済み",
      rejected: "却下",
    })[status];
  const statusBadgeClass = (status: Expense["status"]) =>
    ({
      draft: "bg-slate-100 text-slate-700",
      submitted: "bg-amber-100 text-amber-800",
      approved: "bg-emerald-100 text-emerald-700",
      rejected: "bg-rose-100 text-rose-700",
    })[status];

  return (
    <div className='min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-100 text-slate-900'>
      <main className='mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 lg:px-8'>
        <div className='space-y-6'>
          <header className='space-y-3'>
            <span className='inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700'>
              ファイナンストラッカー
            </span>
            <div className='flex flex-col gap-1'>
              <h1 className='text-3xl font-semibold tracking-tight text-slate-900'>支出</h1>
              <p className='text-sm text-slate-600'>
                支出をスマートに記録。カテゴリと日付を選んで「保存」を押すだけです。
              </p>
            </div>
          </header>

          <form
            onSubmit={handleFilterSubmit}
            className='grid gap-3 rounded-xl border border-slate-200 bg-white/80 p-4 shadow-sm md:grid-cols-4'>
            <div className='space-y-1'>
              <Label htmlFor='q'>メモ検索</Label>
              <Input
                id='q'
                value={filters.q}
                onChange={(e) => setFilters((p) => ({ ...p, q: e.target.value }))}
                placeholder='memo を含む'
              />
            </div>
            <div className='space-y-1'>
              <Label htmlFor='from'>From</Label>
              <Input
                id='from'
                type='date'
                value={filters.from}
                onChange={(e) => setFilters((p) => ({ ...p, from: e.target.value }))}
              />
            </div>
            <div className='space-y-1'>
              <Label htmlFor='to'>To</Label>
              <Input
                id='to'
                type='date'
                value={filters.to}
                onChange={(e) => setFilters((p) => ({ ...p, to: e.target.value }))}
              />
            </div>
            <div className='space-y-1'>
              <Label htmlFor='category'>カテゴリ</Label>
              <select
                id='category'
                className='w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm'
                value={filters.category_id}
                onChange={(e) => setFilters((p) => ({ ...p, category_id: e.target.value }))}>
                <option value=''>すべて</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className='md:col-span-4 flex justify-end gap-2 pt-1'>
              <Button
                type='button'
                variant='outline'
                onClick={() => {
                  setFilters({ q: "", from: "", to: "", category_id: "" });
                  setPage(1);
                  fetchExpenses();
                }}>
                クリア
              </Button>
              <Button type='submit'>検索</Button>
            </div>
          </form>

          <div className='grid gap-6 lg:grid-cols-[1fr,1.1fr]'>
            <div className='rounded-2xl border border-slate-200 bg-white/95 p-6 shadow-lg shadow-emerald-50 backdrop-blur'>
              <div className='space-y-1 border-b border-slate-100 pb-4'>
                <h2 className='text-2xl font-semibold text-slate-900'>支出を登録</h2>
                <p className='text-sm text-slate-500'>必須項目を入力し、保存してください。</p>
              </div>
              <form className='mt-6 space-y-5' onSubmit={handleCreateSubmit}>
                <Label className='space-y-2'>
                  <span className='text-sm font-medium text-slate-800'>カテゴリ</span>
                  {loadingCategories && (
                    <div className='space-y-2'>
                      {Array.from({ length: 4 }).map((_, i) => (
                        <Skeleton key={i} className='h-10 w-full rounded-md' />
                      ))}
                    </div>
                  )}
                  {!loadingCategories && categoriesError && (
                    <div className='flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-800'>
                      <span>Failed to load categories</span>
                      <Button
                        type='button'
                        variant='outline'
                        className='px-3 py-1 text-xs'
                        onClick={fetchCategories}>
                        Retry
                      </Button>
                    </div>
                  )}
                  {!loadingCategories && !categoriesError && (
                    <div className='relative'>
                      <select
                        value={createForm.expense_category_id}
                        onChange={(e) => setCreateForm((p) => ({ ...p, expense_category_id: e.target.value }))}
                        className='w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm shadow-sm transition focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100'
                        disabled={activeCategories.length === 0 || saving}>
                        <option value=''>カテゴリを選択</option>
                        {activeCategories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                      {fieldError(createErrors, "expense_category_id") && (
                        <p className='mt-1 text-xs text-red-600'>{fieldError(createErrors, "expense_category_id")}</p>
                      )}
                    </div>
                  )}
                </Label>

                <div className='grid gap-4 sm:grid-cols-2'>
                  <Label className='space-y-2'>
                    <span className='text-sm font-medium text-slate-800'>金額</span>
                    <div className='relative'>
                      <Input
                        type='number'
                        min={1}
                        value={createForm.amount}
                        onChange={(e) => setCreateForm((p) => ({ ...p, amount: e.target.value }))}
                        className='pr-16'
                        disabled={saving}
                      />
                      <div className='pointer-events-none absolute inset-y-0 right-2 flex items-center'>
                        <span className='rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600'>
                          JPY
                        </span>
                      </div>
                    </div>
                    {fieldError(createErrors, "amount") && (
                      <p className='text-xs text-red-600'>{fieldError(createErrors, "amount")}</p>
                    )}
                  </Label>
                  <Label className='space-y-2'>
                    <span className='text-sm font-medium text-slate-800'>日付</span>
                    <Input
                      type='date'
                      value={createForm.spent_at}
                      onChange={(e) => setCreateForm((p) => ({ ...p, spent_at: e.target.value }))}
                      disabled={saving}
                    />
                    {fieldError(createErrors, "spent_at") && (
                      <p className='text-xs text-red-600'>{fieldError(createErrors, "spent_at")}</p>
                    )}
                  </Label>
                </div>

                <Label className='space-y-2'>
                  <span className='text-sm font-medium text-slate-800'>メモ（任意）</span>
                  <Textarea
                    value={createForm.memo}
                    onChange={(e) => setCreateForm((p) => ({ ...p, memo: e.target.value }))}
                    className='min-h-[100px]'
                    disabled={saving}
                  />
                  {fieldError(createErrors, "memo") && (
                    <p className='text-xs text-red-600'>{fieldError(createErrors, "memo")}</p>
                  )}
                </Label>

                <div className='pt-2'>
                  <Button
                    type='submit'
                    className='w-full bg-emerald-600 text-white shadow-md shadow-emerald-100 transition hover:-translate-y-0.5 hover:bg-emerald-700 hover:shadow-lg hover:shadow-emerald-200 disabled:translate-y-0 disabled:shadow-none disabled:cursor-not-allowed'
                    disabled={categories.length === 0 || saving || loadingCategories || !!categoriesError}>
                    {saving ? "保存中..." : "保存"}
                  </Button>
                </div>
              </form>
            </div>

            <div className='rounded-2xl border border-slate-200 bg-white/95 shadow-lg shadow-slate-100 backdrop-blur'>
              <div className='flex items-center justify-between border-b border-slate-100 px-6 py-4'>
                <div>
                  <h2 className='text-lg font-semibold text-slate-900'>支出一覧</h2>
                  <p className='text-xs text-slate-500'>最新順に並びます</p>
                </div>
                <div className='flex items-center gap-2'>
                  <Button
                    variant='outline'
                    className='px-3 py-1 text-xs'
                    onClick={prevPage}
                    disabled={!meta || meta.current_page <= 1}>
                    前へ
                  </Button>
                  <span className='text-sm text-slate-600'>
                    {meta ? `${meta.current_page}/${meta.last_page} (全${meta.total})` : ""}
                  </span>
                  <Button
                    variant='outline'
                    className='px-3 py-1 text-xs'
                    onClick={nextPage}
                    disabled={!meta || meta.current_page >= meta.last_page}>
                    次へ
                  </Button>
                </div>
              </div>
              <div className='p-2'>
                <Table className='divide-y divide-slate-100'>
                  <TableHeader>
                    <TableRow>
                      <TableHead className='text-slate-500'>カテゴリ</TableHead>
                      <TableHead className='text-slate-500'>日付</TableHead>
                      <TableHead className='text-right text-slate-500'>金額</TableHead>
                      <TableHead className='text-right text-slate-500'>アクション</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading &&
                      Array.from({ length: 4 }).map((_, i) => (
                        <TableRow key={`sk-${i}`}>
                          <TableCell>
                            <Skeleton className='h-4 w-24' />
                          </TableCell>
                          <TableCell>
                            <Skeleton className='h-4 w-20' />
                          </TableCell>
                          <TableCell className='text-right'>
                            <Skeleton className='ml-auto h-4 w-16' />
                          </TableCell>
                          <TableCell className='text-right'>
                            <Skeleton className='ml-auto h-8 w-20' />
                          </TableCell>
                        </TableRow>
                      ))}

                    {!loading && expenses.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={4}>
                          <div className='flex flex-col items-center gap-2 py-6 text-center'>
                            <div className='flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500'>
                              𐄂
                            </div>
                            <p className='text-sm font-semibold text-slate-700'>データがありません</p>
                            <p className='text-xs text-slate-500'>フォームから追加してください。</p>
                          </div>
                        </TableCell>
                      </TableRow>
                    )}

                    {!loading &&
                      expenses.map((expense) => (
                        <TableRow key={expense.id} className='hover:bg-slate-50/80'>
                          <TableCell className='space-y-1'>
                            <Badge className='bg-emerald-50 text-emerald-700'>
                              {expense.category?.name ?? "未分類"}
                            </Badge>
                            <Badge className={statusBadgeClass(expense.status)}>{statusLabel(expense.status)}</Badge>
                            <p className='text-xs text-slate-500'>{expense.memo ?? "—"}</p>
                            {expense.rejection_reason && (
                              <p className='text-xs text-rose-600'>却下理由: {expense.rejection_reason}</p>
                            )}
                          </TableCell>
                          <TableCell className='text-sm text-slate-700'>
                            {new Intl.DateTimeFormat("ja-JP", { dateStyle: "medium" }).format(
                              new Date(expense.spent_at),
                            )}
                          </TableCell>
                          <TableCell className='text-right text-base font-bold text-emerald-600'>
                            ¥{expense.amount.toLocaleString()}
                          </TableCell>
                          <TableCell className='text-right'>
                            <DropdownMenu>
                              <DropdownMenuTrigger>
                                <Button variant='outline' className='px-3 py-1 text-xs'>
                                  操作
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align='end'>
                                {canMutateDraft(expense) && (
                                  <DropdownMenuItem onSelect={() => openEdit(expense)}>編集</DropdownMenuItem>
                                )}
                                {canMutateDraft(expense) && (
                                  <DropdownMenuItem
                                    onSelect={() => {
                                      if (processingStatusId === expense.id) return;
                                      void handleSubmitExpense(expense);
                                    }}>
                                    {processingStatusId === expense.id ? "申請中..." : "申請"}
                                  </DropdownMenuItem>
                                )}
                                {canMutateDraft(expense) && (
                                  <DropdownMenuItem className='text-red-600' onSelect={() => handleDelete(expense.id)}>
                                    削除
                                  </DropdownMenuItem>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          </div>

          {isAdmin && (
            <div className='rounded-2xl border border-slate-200 bg-white/95 shadow-lg shadow-slate-100 backdrop-blur'>
              <div className='flex items-center justify-between border-b border-slate-100 px-6 py-4'>
                <div>
                  <h2 className='text-lg font-semibold text-slate-900'>承認待ちキュー</h2>
                  <p className='text-xs text-slate-500'>申請中の支出を承認または却下します</p>
                </div>
                <Button
                  variant='outline'
                  className='px-3 py-1 text-xs'
                  onClick={fetchApprovalQueue}
                  disabled={loadingApprovalQueue}>
                  再取得
                </Button>
              </div>
              <div className='p-2'>
                <Table className='divide-y divide-slate-100'>
                  <TableHeader>
                    <TableRow>
                      <TableHead className='text-slate-500'>申請者</TableHead>
                      <TableHead className='text-slate-500'>カテゴリ</TableHead>
                      <TableHead className='text-slate-500'>日付</TableHead>
                      <TableHead className='text-right text-slate-500'>金額</TableHead>
                      <TableHead className='text-right text-slate-500'>承認</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loadingApprovalQueue &&
                      Array.from({ length: 3 }).map((_, i) => (
                        <TableRow key={`approval-sk-${i}`}>
                          <TableCell><Skeleton className='h-4 w-24' /></TableCell>
                          <TableCell><Skeleton className='h-4 w-20' /></TableCell>
                          <TableCell><Skeleton className='h-4 w-20' /></TableCell>
                          <TableCell className='text-right'><Skeleton className='ml-auto h-4 w-16' /></TableCell>
                          <TableCell className='text-right'><Skeleton className='ml-auto h-8 w-24' /></TableCell>
                        </TableRow>
                      ))}
                    {!loadingApprovalQueue && approvalQueue.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5} className='py-6 text-center text-sm text-slate-500'>
                          承認待ちの申請はありません。
                        </TableCell>
                      </TableRow>
                    )}
                    {!loadingApprovalQueue &&
                      approvalQueue.map((expense) => (
                        <TableRow key={`approval-${expense.id}`} className='hover:bg-slate-50/80'>
                          <TableCell className='text-sm text-slate-700'>
                            <div>{expense.user?.name ?? "—"}</div>
                            <div className='text-xs text-slate-500'>{expense.user?.email ?? ""}</div>
                          </TableCell>
                          <TableCell>
                            <Badge className='bg-amber-100 text-amber-800'>
                              {expense.category?.name ?? "未分類"}
                            </Badge>
                          </TableCell>
                          <TableCell className='text-sm text-slate-700'>
                            {new Intl.DateTimeFormat("ja-JP", { dateStyle: "medium" }).format(
                              new Date(expense.spent_at),
                            )}
                          </TableCell>
                          <TableCell className='text-right text-base font-bold text-amber-700'>
                            ¥{expense.amount.toLocaleString()}
                          </TableCell>
                          <TableCell className='text-right'>
                            <div className='flex justify-end gap-2'>
                              <Button
                                className='px-3 py-1 text-xs'
                                onClick={() => handleApproveExpense(expense)}
                                disabled={processingStatusId === expense.id}>
                                承認
                              </Button>
                              <Button
                                variant='outline'
                                className='px-3 py-1 text-xs'
                                onClick={() => handleRejectExpense(expense)}
                                disabled={processingStatusId === expense.id}>
                                却下
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </div>
      </main>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogHeader>
          <DialogTitle>支出を編集</DialogTitle>
          <DialogDescription>入力内容を更新します。</DialogDescription>
        </DialogHeader>
        <form className='space-y-4' onSubmit={handleEditSubmit}>
          <div className='grid gap-4 sm:grid-cols-2'>
            <Label>
              支出日
              <Input
                type='date'
                value={editForm.spent_at}
                onChange={(e) => setEditForm((p) => ({ ...p, spent_at: e.target.value }))}
                disabled={updating}
              />
              {fieldError(editErrors, "spent_at") && (
                <p className='text-xs text-red-600'>{fieldError(editErrors, "spent_at")}</p>
              )}
            </Label>
            <Label>
              金額（円）
              <Input
                type='number'
                min={1}
                value={editForm.amount}
                onChange={(e) => setEditForm((p) => ({ ...p, amount: e.target.value }))}
                disabled={updating}
              />
              {fieldError(editErrors, "amount") && (
                <p className='text-xs text-red-600'>{fieldError(editErrors, "amount")}</p>
              )}
            </Label>
          </div>
          <Label>
            カテゴリ
            <select
              value={editForm.expense_category_id}
              onChange={(e) => setEditForm((p) => ({ ...p, expense_category_id: e.target.value }))}
              className='w-full rounded-md border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-200'
              disabled={loadingCategories || categories.length === 0 || updating}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              {categories.length === 0 && <option value=''>カテゴリがありません</option>}
            </select>
            {fieldError(editErrors, "expense_category_id") && (
              <p className='text-xs text-red-600'>{fieldError(editErrors, "expense_category_id")}</p>
            )}
          </Label>
          <Label>
            メモ
            <Textarea
              value={editForm.memo}
              onChange={(e) => setEditForm((p) => ({ ...p, memo: e.target.value }))}
              className='min-h-[80px]'
              disabled={updating}
            />
            {fieldError(editErrors, "memo") && <p className='text-xs text-red-600'>{fieldError(editErrors, "memo")}</p>}
          </Label>
          <DialogFooter>
            <Button variant='outline' type='button' onClick={() => setEditOpen(false)}>
              キャンセル
            </Button>
            <Button type='submit' disabled={updating}>
              {updating ? "保存中..." : "更新する"}
            </Button>
          </DialogFooter>
        </form>
      </Dialog>
    </div>
  );
}
