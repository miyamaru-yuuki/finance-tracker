"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  useToast,
} from "@/components/ui-kit";
import { ExpenseCategory, ValidationError } from "../../../lib/api-types";
import {
  createBudget,
  deleteBudget,
  updateBudget,
} from "../../../lib/api";
import type { Budget } from "../../../lib/api";
import { formatLocalMonth } from "../../../lib/date";

type Errors = ValidationError["errors"] | undefined;
type BudgetsClientProps = {
  initialMonth: string;
  initialBudgets: Budget[];
  initialCategories: ExpenseCategory[];
  initialBudgetsError?: string | null;
  initialCategoriesError?: string | null;
};

const currentMonth = () => formatLocalMonth();

const yen = (amount: number) => `¥${amount.toLocaleString()}`;
const getApiErrorMessage = (error: unknown, fallback: string) =>
  error && typeof error === "object" && "message" in error && typeof error.message === "string"
    ? error.message
    : fallback;

export function BudgetsClient({
  initialMonth,
  initialBudgets,
  initialCategories,
  initialBudgetsError = null,
  initialCategoriesError = null,
}: BudgetsClientProps) {
  const router = useRouter();
  const { addToast } = useToast();
  const [monthInput, setMonthInput] = useState(initialMonth);
  const month = initialMonth;
  const budgets = initialBudgets;
  const categories = initialCategories;
  const loading = false;
  const loadingCategories = false;
  const [saving, setSaving] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [createErrors, setCreateErrors] = useState<Errors>({});
  const [editErrors, setEditErrors] = useState<Errors>({});
  const [editing, setEditing] = useState<Budget | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    expense_category_id: "",
    amount: "",
    alert_threshold: "80",
  });
  const [editForm, setEditForm] = useState({
    month: currentMonth(),
    expense_category_id: "",
    amount: "",
    alert_threshold: "80",
  });

  const activeCategories = useMemo(
    () => categories.filter((category) => category.is_active),
    [categories],
  );

  const selectedMonthTotal = useMemo(
    () => budgets.reduce((sum, budget) => sum + budget.amount, 0),
    [budgets],
  );
  const selectedCreateCategoryId = createForm.expense_category_id || String(activeCategories[0]?.id ?? "");

  const fieldError = (errors: Errors, key: string) => errors?.[key]?.[0];
  const navigateToMonth = (nextMonth: string) => {
    const params = new URLSearchParams();
    if (nextMonth) params.set("month", nextMonth);
    const qs = params.toString();
    router.push(qs ? `/budgets?${qs}` : "/budgets");
  };

  const refreshServerData = () => {
    router.refresh();
  };

  const validateCreateForm = () => {
    const errors: Record<string, string[]> = {};
    if (!monthInput) errors.month = ["月を選択してください"];
    if (!selectedCreateCategoryId) errors.expense_category_id = ["カテゴリを選択してください"];
    if (!createForm.amount) errors.amount = ["金額を入力してください"];
    if (!createForm.alert_threshold) errors.alert_threshold = ["通知しきい値を入力してください"];

    const amount = Number(createForm.amount);
    const alertThreshold = Number(createForm.alert_threshold);
    if (createForm.amount && (!Number.isFinite(amount) || Number.isNaN(amount))) {
      errors.amount = ["数値を入力してください"];
    } else if (createForm.amount && !Number.isInteger(amount)) {
      errors.amount = ["整数で入力してください"];
    } else if (createForm.amount && amount < 1) {
      errors.amount = ["1以上の金額を入力してください"];
    }
    if (createForm.alert_threshold && (!Number.isFinite(alertThreshold) || Number.isNaN(alertThreshold))) {
      errors.alert_threshold = ["数値を入力してください"];
    } else if (createForm.alert_threshold && !Number.isInteger(alertThreshold)) {
      errors.alert_threshold = ["整数で入力してください"];
    } else if (createForm.alert_threshold && (alertThreshold < 1 || alertThreshold > 100)) {
      errors.alert_threshold = ["1から100の範囲で入力してください"];
    }

    return errors;
  };

  const validateEditForm = () => {
    const errors: Record<string, string[]> = {};
    if (!editForm.month) errors.month = ["月を選択してください"];
    if (!editForm.expense_category_id) errors.expense_category_id = ["カテゴリを選択してください"];
    if (!editForm.amount) errors.amount = ["金額を入力してください"];
    if (!editForm.alert_threshold) errors.alert_threshold = ["通知しきい値を入力してください"];

    const amount = Number(editForm.amount);
    const alertThreshold = Number(editForm.alert_threshold);
    if (editForm.amount && (!Number.isFinite(amount) || Number.isNaN(amount))) {
      errors.amount = ["数値を入力してください"];
    } else if (editForm.amount && !Number.isInteger(amount)) {
      errors.amount = ["整数で入力してください"];
    } else if (editForm.amount && amount < 1) {
      errors.amount = ["1以上の金額を入力してください"];
    }
    if (editForm.alert_threshold && (!Number.isFinite(alertThreshold) || Number.isNaN(alertThreshold))) {
      errors.alert_threshold = ["数値を入力してください"];
    } else if (editForm.alert_threshold && !Number.isInteger(alertThreshold)) {
      errors.alert_threshold = ["整数で入力してください"];
    } else if (editForm.alert_threshold && (alertThreshold < 1 || alertThreshold > 100)) {
      errors.alert_threshold = ["1から100の範囲で入力してください"];
    }

    return errors;
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors = validateCreateForm();
    setCreateErrors(errors);
    if (Object.keys(errors).length > 0) {
      addToast({ variant: "destructive", title: "入力エラー", description: "入力内容を確認してください" });
      return;
    }

    setSaving(true);
    const { error, sessionExpired } = await createBudget({
      month: monthInput,
      expense_category_id: Number(selectedCreateCategoryId),
      amount: Number(createForm.amount),
      alert_threshold: Number(createForm.alert_threshold),
    });
    setSaving(false);

    if (sessionExpired) return;
    if (error?.status === 422 && "errors" in error) {
      setCreateErrors(error.errors);
      addToast({ variant: "destructive", title: "登録できません", description: "同じ月・カテゴリの予算が既にある可能性があります" });
      return;
    }
    if (error) {
      addToast({ variant: "destructive", title: "登録失敗", description: getApiErrorMessage(error, "予算を登録できませんでした") });
      return;
    }

    setCreateForm({
      expense_category_id: activeCategories[0]?.id ? String(activeCategories[0].id) : "",
      amount: "",
      alert_threshold: "80",
    });
    setCreateErrors({});
    if (monthInput !== month) {
      navigateToMonth(monthInput);
    } else {
      refreshServerData();
    }
    addToast({ title: "予算を登録しました" });
  };

  const openEdit = (budget: Budget) => {
    setEditing(budget);
    setEditForm({
      month: budget.month,
      expense_category_id: String(budget.expense_category_id),
      amount: String(budget.amount),
      alert_threshold: String(budget.alert_threshold),
    });
    setEditErrors({});
    setEditOpen(true);
  };

  const handleUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;

    const errors = validateEditForm();
    setEditErrors(errors);
    if (Object.keys(errors).length > 0) {
      addToast({ variant: "destructive", title: "入力エラー", description: "入力内容を確認してください" });
      return;
    }

    setUpdating(true);
    const { error, sessionExpired } = await updateBudget(editing.id, {
      month: editForm.month,
      expense_category_id: Number(editForm.expense_category_id),
      amount: Number(editForm.amount),
      alert_threshold: Number(editForm.alert_threshold),
    });
    setUpdating(false);

    if (sessionExpired) return;
    if (error?.status === 422 && "errors" in error) {
      setEditErrors(error.errors);
      addToast({ variant: "destructive", title: "更新できません", description: "同じ月・カテゴリの予算が既にある可能性があります" });
      return;
    }
    if (error) {
      addToast({ variant: "destructive", title: "更新失敗", description: getApiErrorMessage(error, "予算を更新できませんでした") });
      return;
    }

    setEditOpen(false);
    setEditing(null);
    if (editForm.month !== month) {
      navigateToMonth(editForm.month);
    } else {
      refreshServerData();
    }
    addToast({ title: "予算を更新しました" });
  };

  const handleDelete = async (budget: Budget) => {
    const ok = window.confirm(`${budget.category?.name ?? "このカテゴリ"} の予算を削除しますか？`);
    if (!ok) return;

    const { error, sessionExpired } = await deleteBudget(budget.id);
    if (sessionExpired) return;
    if (error) {
      addToast({ variant: "destructive", title: "削除失敗", description: getApiErrorMessage(error, "予算を削除できませんでした") });
      return;
    }

    refreshServerData();
    addToast({ title: "予算を削除しました" });
  };

  const renderFieldError = (errors: Errors, key: string) => {
    const message = fieldError(errors, key);
    if (!message) return null;
    return <p className="text-xs font-medium text-red-600">{message}</p>;
  };

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Budgets</p>
        <h1 className="text-3xl font-semibold text-slate-900">月次予算</h1>
        <p className="text-sm text-slate-600">カテゴリごとの月次予算を登録・更新できます。</p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>予算を登録</CardTitle>
          <CardDescription>同じ月・同じカテゴリには1件だけ登録できます。</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreateSubmit} className="grid gap-4 md:grid-cols-5">
            <Label className="space-y-2">
              <span>月</span>
              <Input
                type="month"
                value={monthInput}
                onChange={(e) => setMonthInput(e.target.value)}
                onBlur={() => navigateToMonth(monthInput)}
              />
              {renderFieldError(createErrors, "month")}
            </Label>

            <Label className="space-y-2 md:col-span-1">
              <span>カテゴリ</span>
              <select
                value={selectedCreateCategoryId}
                onChange={(e) => setCreateForm((prev) => ({ ...prev, expense_category_id: e.target.value }))}
                disabled={loadingCategories || Boolean(initialCategoriesError)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm disabled:bg-slate-50"
              >
                <option value="">選択してください</option>
                {activeCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
              {initialCategoriesError && <p className="text-xs font-medium text-red-600">{initialCategoriesError}</p>}
              {renderFieldError(createErrors, "expense_category_id")}
            </Label>

            <Label className="space-y-2">
              <span>予算金額</span>
              <Input
                type="number"
                min={1}
                step={1}
                value={createForm.amount}
                onChange={(e) => setCreateForm((prev) => ({ ...prev, amount: e.target.value }))}
                placeholder="50000"
              />
              {renderFieldError(createErrors, "amount")}
            </Label>

            <Label className="space-y-2">
              <span>通知しきい値 (%)</span>
              <Input
                type="number"
                min={1}
                max={100}
                step={1}
                value={createForm.alert_threshold}
                onChange={(e) => setCreateForm((prev) => ({ ...prev, alert_threshold: e.target.value }))}
                placeholder="80"
              />
              {renderFieldError(createErrors, "alert_threshold")}
            </Label>

            <div className="flex items-end">
              <Button type="submit" disabled={saving || loadingCategories || activeCategories.length === 0} className="w-full">
                {saving ? "登録中..." : "登録"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <CardTitle>既存予算一覧</CardTitle>
            <CardDescription>{month} の登録済み予算</CardDescription>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Input
              type="month"
              value={monthInput}
              onChange={(e) => setMonthInput(e.target.value)}
              onBlur={() => navigateToMonth(monthInput)}
              className="w-full sm:w-44"
            />
            <Badge className="bg-emerald-50 text-emerald-700">合計 {yen(selectedMonthTotal)}</Badge>
          </div>
        </CardHeader>
        <CardContent>
          {initialBudgetsError ? (
            <div className="rounded-xl border border-red-200 p-8 text-center text-sm text-red-600">
              {initialBudgetsError}
            </div>
          ) : loading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-10 w-full" />
              ))}
            </div>
          ) : budgets.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
              この月の予算はまだ登録されていません。
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>カテゴリ</TableHead>
                  <TableHead className="text-right">予算金額</TableHead>
                  <TableHead className="text-right">通知しきい値</TableHead>
                  <TableHead className="text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {budgets.map((budget) => (
                  <TableRow key={budget.id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Badge className="bg-slate-100 text-slate-700">{budget.category?.name ?? "未分類"}</Badge>
                        <span className="text-xs text-slate-500">{budget.month}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-semibold text-slate-900">{yen(budget.amount)}</TableCell>
                    <TableCell className="text-right text-sm text-slate-600">{budget.alert_threshold}%</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button type="button" variant="outline" onClick={() => openEdit(budget)}>
                          編集
                        </Button>
                        <Button type="button" variant="danger" onClick={() => handleDelete(budget)}>
                          削除
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <form onSubmit={handleUpdateSubmit}>
          <DialogHeader>
            <DialogTitle>予算を編集</DialogTitle>
            <DialogDescription>月・カテゴリ・金額を変更できます。</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Label className="space-y-2">
              <span>月</span>
              <Input
                type="month"
                value={editForm.month}
                onChange={(e) => setEditForm((prev) => ({ ...prev, month: e.target.value }))}
              />
              {renderFieldError(editErrors, "month")}
            </Label>
            <Label className="space-y-2">
              <span>カテゴリ</span>
              <select
                value={editForm.expense_category_id}
                onChange={(e) => setEditForm((prev) => ({ ...prev, expense_category_id: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm"
              >
                {activeCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
              {renderFieldError(editErrors, "expense_category_id")}
            </Label>
            <Label className="space-y-2">
              <span>予算金額</span>
              <Input
                type="number"
                min={1}
                step={1}
                value={editForm.amount}
                onChange={(e) => setEditForm((prev) => ({ ...prev, amount: e.target.value }))}
              />
              {renderFieldError(editErrors, "amount")}
            </Label>
            <Label className="space-y-2">
              <span>通知しきい値 (%)</span>
              <Input
                type="number"
                min={1}
                max={100}
                step={1}
                value={editForm.alert_threshold}
                onChange={(e) => setEditForm((prev) => ({ ...prev, alert_threshold: e.target.value }))}
              />
              {renderFieldError(editErrors, "alert_threshold")}
            </Label>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
              キャンセル
            </Button>
            <Button type="submit" disabled={updating}>
              {updating ? "更新中..." : "更新"}
            </Button>
          </DialogFooter>
        </form>
      </Dialog>
    </div>
  );
}
