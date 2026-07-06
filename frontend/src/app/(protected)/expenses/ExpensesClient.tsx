"use client";

import { useRef, useState } from "react";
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
} from "@/components/ui-kit";
import { Expense, ExpenseCategory, ValidationError } from "../../../lib/api-types";
import {
  approveExpense,
  createExpense,
  deleteExpense,
  rejectExpense,
  submitExpense,
  updateExpense,
} from "../../../lib/api";
import { formatLocalDate } from "../../../lib/date";
import { useAuth } from "../../../components/auth/AuthProvider";

type Errors = ValidationError["errors"] | undefined;
type ExpenseListMeta = { current_page: number; last_page: number; per_page: number; total: number };
type ExpenseFilters = {
  q: string;
  from: string;
  to: string;
  category_id: string;
};
type ExpensesClientProps = {
  initialExpenses: Expense[];
  initialApprovalQueue: Expense[];
  initialCategories: ExpenseCategory[];
  initialMeta: ExpenseListMeta | null;
  initialFilters: ExpenseFilters;
  initialPage: number;
  initialCategoriesError?: string | null;
  initialExpensesError?: string | null;
  initialApprovalQueueError?: string | null;
};

const today = () => formatLocalDate();

export function ExpensesClient({
  initialExpenses,
  initialApprovalQueue,
  initialCategories,
  initialMeta,
  initialFilters,
  initialPage,
  initialCategoriesError = null,
  initialExpensesError = null,
  initialApprovalQueueError = null,
}: ExpensesClientProps) {
  const router = useRouter();
  const { addToast } = useToast();
  const user = useAuth();
  const isAdmin = Boolean(user.is_admin);
  const expenses = initialExpenses;
  const approvalQueue = initialApprovalQueue;
  const categories = initialCategories;
  const activeCategories = categories.filter((c) => c.is_active);
  const page = initialPage;
  const meta = initialMeta;
  const categoriesError = initialCategoriesError;
  const expensesError = initialExpensesError;
  const approvalQueueError = initialApprovalQueueError;
  const [filters, setFilters] = useState(initialFilters);
  const [loadingCategories] = useState(false);
  const [loading] = useState(false);
  const [loadingApprovalQueue] = useState(false);
  const [createErrors, setCreateErrors] = useState<Errors>({});
  const [editErrors, setEditErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [processingStatusId, setProcessingStatusId] = useState<number | null>(null);
  const [createForm, setCreateForm] = useState({
    spent_at: today(),
    amount: "",
    expense_category_id: activeCategories[0]?.id ? String(activeCategories[0].id) : "",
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

  const handleFilterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigateWithFilters(filters, 1);
  };

  const nextPage = () => {
    if (meta && meta.current_page < meta.last_page) {
      navigateWithFilters(filters, page + 1);
    }
  };

  const prevPage = () => {
    if (meta && meta.current_page > 1) {
      navigateWithFilters(filters, page - 1);
    }
  };

  const navigateWithFilters = (nextFilters: ExpenseFilters, nextPage: number) => {
    const params = new URLSearchParams();
    if (nextPage > 1) params.set("page", String(nextPage));
    Object.entries(nextFilters).forEach(([key, value]) => {
      if (value) params.set(key, value);
    });
    const qs = params.toString();
    router.push(qs ? `/expenses?${qs}` : "/expenses");
  };

  const refreshServerData = () => {
    router.refresh();
  };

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
    const { error, sessionExpired } = await createExpense(payload, idempotencyKeyRef.current);
    setSaving(false);

    if (sessionExpired) return;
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
    refreshServerData();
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
    const { error, sessionExpired } = await updateExpense(editing.id, payload);
    setUpdating(false);

    if (sessionExpired) return;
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
      refreshServerData();
      setEditOpen(false);
      setEditing(null);
      return;
    }
    if (error) {
      addToast({ variant: "destructive", title: "更新失敗", description: `code ${error.status}` });
      return;
    }

    refreshServerData();
    setEditOpen(false);
    setEditing(null);
    addToast({ title: "Saved" });
  };

  const handleDelete = async (id: number) => {
    const ok = window.confirm("削除してよいですか？");
    if (!ok) return;

    const { error, sessionExpired } = await deleteExpense(id);
    if (sessionExpired) return;
    if (error?.status === 404) {
      addToast({ variant: "destructive", title: "削除失敗", description: "対象が見つかりません" });
      return;
    }
    if (error) {
      addToast({ variant: "destructive", title: "削除失敗", description: `code ${error.status}` });
      return;
    }

    if (meta && meta.current_page > 1 && expenses.length === 1) {
      navigateWithFilters(filters, page - 1);
    } else {
      refreshServerData();
    }
    addToast({ title: "削除しました" });
  };

  const handleSubmitExpense = async (expense: Expense) => {
    setProcessingStatusId(expense.id);
    const { error, sessionExpired } = await submitExpense(expense.id, expense.lock_version);
    setProcessingStatusId(null);

    if (sessionExpired) return;
    if (error?.status === 409) {
      addToast({
        variant: "destructive",
        title: "申請失敗",
        description: "他の更新と競合しました。最新の内容を再読み込みしてください。",
      });
      refreshServerData();
      return;
    }
    if (error) {
      addToast({ variant: "destructive", title: "申請失敗", description: `code ${error.status}` });
      return;
    }

    refreshServerData();
    addToast({ title: "申請しました" });
  };

  const handleApproveExpense = async (expense: Expense) => {
    setProcessingStatusId(expense.id);
    const { error, sessionExpired } = await approveExpense(expense.id, expense.lock_version);
    setProcessingStatusId(null);

    if (sessionExpired) {
      return;
    } else if (error?.status === 409) {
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

    refreshServerData();
  };

  const handleRejectExpense = async (expense: Expense) => {
    const reason = window.prompt("却下理由（任意）", expense.rejection_reason ?? "");
    if (reason === null) return;

    setProcessingStatusId(expense.id);
    const { error, sessionExpired } = await rejectExpense(expense.id, expense.lock_version, reason);
    setProcessingStatusId(null);

    if (sessionExpired) {
      return;
    } else if (error?.status === 409) {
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

    refreshServerData();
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
    <div className='text-slate-900'>
      <main className='flex flex-col gap-8'>
        <div className='space-y-6'>
          <header className='space-y-3'>
            <span className='inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700'>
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
            className='grid gap-3 rounded-lg border border-slate-200/80 bg-white p-4 shadow-sm shadow-slate-200/70 md:grid-cols-4'>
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
                  const nextFilters = { q: "", from: "", to: "", category_id: "" };
                  setFilters(nextFilters);
                  navigateWithFilters(nextFilters, 1);
                }}>
                クリア
              </Button>
              <Button type='submit'>検索</Button>
            </div>
          </form>

          <div className='grid gap-6 lg:grid-cols-[1fr,1.1fr]'>
            <div className='overflow-hidden rounded-lg border border-slate-200/80 bg-white shadow-sm shadow-slate-200/70'>
              <div className='space-y-1 border-b border-slate-100 bg-slate-50/70 px-6 py-4'>
                <h2 className='text-base font-semibold text-slate-950'>支出を登録</h2>
                <p className='text-sm text-slate-500'>必須項目を入力し、保存してください。</p>
              </div>
              <form className='space-y-5 p-6' onSubmit={handleCreateSubmit}>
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
                    <p className='rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700'>
                      {categoriesError}
                    </p>
                  )}
                  {!loadingCategories && !categoriesError && (
                    <select
                      className='w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm'
                      value={createForm.expense_category_id}
                      onChange={(e) => setCreateForm((prev) => ({ ...prev, expense_category_id: e.target.value }))}>
                      {activeCategories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  )}
                  {fieldError(createErrors, "expense_category_id") && (
                    <p className='text-sm text-rose-600'>{fieldError(createErrors, "expense_category_id")}</p>
                  )}
                </Label>

                <div className='grid gap-4 sm:grid-cols-2'>
                  <Label className='space-y-2'>
                    <span className='text-sm font-medium text-slate-800'>日付</span>
                    <Input
                      type='date'
                      value={createForm.spent_at}
                      onChange={(e) => setCreateForm((prev) => ({ ...prev, spent_at: e.target.value }))}
                    />
                    {fieldError(createErrors, "spent_at") && (
                      <p className='text-sm text-rose-600'>{fieldError(createErrors, "spent_at")}</p>
                    )}
                  </Label>

                  <Label className='space-y-2'>
                    <span className='text-sm font-medium text-slate-800'>金額</span>
                    <Input
                      inputMode='numeric'
                      placeholder='1200'
                      value={createForm.amount}
                      onChange={(e) => setCreateForm((prev) => ({ ...prev, amount: e.target.value }))}
                    />
                    {fieldError(createErrors, "amount") && (
                      <p className='text-sm text-rose-600'>{fieldError(createErrors, "amount")}</p>
                    )}
                  </Label>
                </div>

                <Label className='space-y-2'>
                  <span className='text-sm font-medium text-slate-800'>メモ</span>
                  <Textarea
                    rows={4}
                    placeholder='ランチ、電車代など'
                    value={createForm.memo}
                    onChange={(e) => setCreateForm((prev) => ({ ...prev, memo: e.target.value }))}
                  />
                  {fieldError(createErrors, "memo") && (
                    <p className='text-sm text-rose-600'>{fieldError(createErrors, "memo")}</p>
                  )}
                </Label>

                <Button type='submit' className='w-full sm:w-auto' disabled={saving || loadingCategories || !!categoriesError}>
                  {saving ? "保存中..." : "保存"}
                </Button>
              </form>
            </div>

            <div className='space-y-6'>
              <section className='overflow-hidden rounded-lg border border-slate-200/80 bg-white shadow-sm shadow-slate-200/70'>
                <div className='flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-6 py-4'>
                  <div>
                    <h2 className='text-base font-semibold text-slate-950'>支出一覧</h2>
                    <p className='text-sm text-slate-500'>登録済みの支出を確認し、必要に応じて編集できます。</p>
                  </div>
                  <Badge className='bg-slate-100 text-slate-700'>{meta?.total ?? expenses.length} 件</Badge>
                </div>

                <div className='p-6'>
                <div className='rounded-lg border border-slate-200'>
                  <div className='overflow-x-auto overflow-y-visible'>
                    <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>日付</TableHead>
                        <TableHead>カテゴリ</TableHead>
                        <TableHead className='text-right'>金額</TableHead>
                        <TableHead>状態</TableHead>
                        <TableHead>メモ</TableHead>
                        <TableHead className='w-[80px] text-right'>操作</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {expensesError ? (
                        <TableRow>
                          <TableCell colSpan={6} className='py-10 text-center text-sm text-rose-600'>
                            {expensesError}
                          </TableCell>
                        </TableRow>
                      ) : loading ? (
                        Array.from({ length: 4 }).map((_, i) => (
                          <TableRow key={i}>
                            <TableCell colSpan={6}>
                              <Skeleton className='h-10 w-full' />
                            </TableCell>
                          </TableRow>
                        ))
                      ) : expenses.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} className='py-10 text-center text-sm text-slate-500'>
                            支出がありません
                          </TableCell>
                        </TableRow>
                      ) : (
                        expenses.map((expense) => (
                          <TableRow key={expense.id}>
                            <TableCell className='font-medium text-slate-700'>{expense.spent_at}</TableCell>
                            <TableCell>{expense.category?.name ?? "未分類"}</TableCell>
                            <TableCell className='text-right font-semibold text-slate-900'>
                              ¥{expense.amount.toLocaleString()}
                            </TableCell>
                            <TableCell>
                              <Badge className={statusBadgeClass(expense.status)}>{statusLabel(expense.status)}</Badge>
                            </TableCell>
                            <TableCell className='max-w-[220px] truncate text-slate-600'>
                              {expense.memo || " - "}
                            </TableCell>
                            <TableCell className='text-right'>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant='ghost' size='sm'>
                                    操作
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align='end'>
                                  {canMutateDraft(expense) && (
                                    <DropdownMenuItem onClick={() => openEdit(expense)}>編集</DropdownMenuItem>
                                  )}
                                  {canMutateDraft(expense) && (
                                    <DropdownMenuItem onClick={() => handleDelete(expense.id)}>削除</DropdownMenuItem>
                                  )}
                                  {canMutateDraft(expense) && (
                                    <DropdownMenuItem onClick={() => handleSubmitExpense(expense)} disabled={processingStatusId === expense.id}>
                                      申請
                                    </DropdownMenuItem>
                                  )}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                    </Table>
                  </div>
                </div>

                <div className='mt-4 flex items-center justify-between'>
                  <p className='text-sm text-slate-500'>
                    {meta ? `${meta.current_page} / ${meta.last_page} ページ` : `${expenses.length} 件`}
                  </p>
                  <div className='flex gap-2'>
                    <Button variant='outline' onClick={prevPage} disabled={!meta || meta.current_page <= 1}>
                      前へ
                    </Button>
                    <Button variant='outline' onClick={nextPage} disabled={!meta || meta.current_page >= meta.last_page}>
                      次へ
                    </Button>
                  </div>
                </div>
                </div>
              </section>

              {isAdmin && (
                <section className='rounded-lg border border-amber-200 bg-amber-50/70 p-6 shadow-sm shadow-amber-100'>
                  <div className='flex items-center justify-between border-b border-amber-100 pb-4'>
                    <div>
                      <h2 className='text-2xl font-semibold text-amber-900'>承認待ち</h2>
                      <p className='text-sm text-amber-700'>申請された支出を確認して承認または却下できます。</p>
                    </div>
                    <Badge className='bg-amber-100 text-amber-800'>{approvalQueue.length} 件</Badge>
                  </div>

                  <div className='mt-4 space-y-3'>
                    {approvalQueueError ? (
                      <p className='rounded-xl border border-rose-200 bg-white/70 px-4 py-6 text-center text-sm text-rose-700'>
                        {approvalQueueError}
                      </p>
                    ) : loadingApprovalQueue ? (
                      Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className='h-24 w-full rounded-xl' />)
                    ) : approvalQueue.length === 0 ? (
                      <p className='rounded-xl border border-dashed border-amber-200 bg-white/70 px-4 py-6 text-center text-sm text-amber-800'>
                        承認待ちの支出はありません
                      </p>
                    ) : (
                      approvalQueue.map((expense) => (
                        <div key={expense.id} className='rounded-xl border border-amber-200 bg-white p-4 shadow-sm'>
                          <div className='flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between'>
                            <div className='space-y-1'>
                              <div className='flex items-center gap-2'>
                                <Badge className='bg-amber-100 text-amber-800'>{expense.user?.name ?? "ユーザー不明"}</Badge>
                                <span className='text-sm text-slate-500'>{expense.spent_at}</span>
                              </div>
                              <p className='text-lg font-semibold text-slate-900'>
                                ¥{expense.amount.toLocaleString()} / {expense.category?.name ?? "未分類"}
                              </p>
                              <p className='text-sm text-slate-600'>{expense.memo || "メモなし"}</p>
                            </div>
                            <div className='flex gap-2'>
                              <Button
                                variant='outline'
                                onClick={() => handleRejectExpense(expense)}
                                disabled={processingStatusId === expense.id}>
                                却下
                              </Button>
                              <Button onClick={() => handleApproveExpense(expense)} disabled={processingStatusId === expense.id}>
                                承認
                              </Button>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              )}
            </div>
          </div>
        </div>
      </main>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogHeader>
          <DialogTitle>支出を編集</DialogTitle>
          <DialogDescription>入力内容を更新すると、支出情報が保存されます。</DialogDescription>
        </DialogHeader>
        <form className='space-y-4' onSubmit={handleEditSubmit}>
          <Label className='space-y-2'>
            <span className='text-sm font-medium text-slate-800'>カテゴリ</span>
            <select
              className='w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm'
              value={editForm.expense_category_id}
              onChange={(e) => setEditForm((prev) => ({ ...prev, expense_category_id: e.target.value }))}>
              {activeCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
            {fieldError(editErrors, "expense_category_id") && (
              <p className='text-sm text-rose-600'>{fieldError(editErrors, "expense_category_id")}</p>
            )}
          </Label>

          <div className='grid gap-4 sm:grid-cols-2'>
            <Label className='space-y-2'>
              <span className='text-sm font-medium text-slate-800'>日付</span>
              <Input
                type='date'
                value={editForm.spent_at}
                onChange={(e) => setEditForm((prev) => ({ ...prev, spent_at: e.target.value }))}
              />
              {fieldError(editErrors, "spent_at") && (
                <p className='text-sm text-rose-600'>{fieldError(editErrors, "spent_at")}</p>
              )}
            </Label>

            <Label className='space-y-2'>
              <span className='text-sm font-medium text-slate-800'>金額</span>
              <Input
                inputMode='numeric'
                value={editForm.amount}
                onChange={(e) => setEditForm((prev) => ({ ...prev, amount: e.target.value }))}
              />
              {fieldError(editErrors, "amount") && (
                <p className='text-sm text-rose-600'>{fieldError(editErrors, "amount")}</p>
              )}
            </Label>
          </div>

          <Label className='space-y-2'>
            <span className='text-sm font-medium text-slate-800'>メモ</span>
            <Textarea
              rows={4}
              value={editForm.memo}
              onChange={(e) => setEditForm((prev) => ({ ...prev, memo: e.target.value }))}
            />
            {fieldError(editErrors, "memo") && <p className='text-sm text-rose-600'>{fieldError(editErrors, "memo")}</p>}
          </Label>

          <DialogFooter>
            <Button type='button' variant='outline' onClick={() => setEditOpen(false)}>
              キャンセル
            </Button>
            <Button type='submit' disabled={updating}>
              {updating ? "更新中..." : "更新する"}
            </Button>
          </DialogFooter>
        </form>
      </Dialog>
    </div>
  );
}
