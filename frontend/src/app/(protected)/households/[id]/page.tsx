"use client";

import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Badge,
  Button,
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
import { Expense, ExpenseCategory, Household, HouseholdMember, ValidationError } from "../../../../lib/api-types";
import {
  createExpense,
  deleteHousehold,
  fetchHousehold,
  fetchHouseholdCategoryReport,
  fetchHouseholdMemberReport,
  fetchHouseholdMonthlyReport,
  inviteHouseholdMember,
  listExpenseCategories,
  listHouseholdExpenses,
  listHouseholdMembers,
  removeHouseholdMember,
} from "../../../../lib/api";
import { formatLocalDate, formatLocalMonth } from "../../../../lib/date";

type Errors = ValidationError["errors"] | undefined;

const getApiErrorMessage = (error: unknown, fallback: string) =>
  error && typeof error === "object" && "message" in error && typeof error.message === "string"
    ? error.message
    : fallback;

export default function HouseholdDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const householdId = Number(id);
  const { addToast } = useToast();
  const idempotencyKeyRef = useRef<string>(crypto.randomUUID());

  const [household, setHousehold] = useState<Household | null>(null);
  const [members, setMembers] = useState<HouseholdMember[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [savingInvite, setSavingInvite] = useState(false);
  const [deletingHousehold, setDeletingHousehold] = useState(false);
  const [createErrors, setCreateErrors] = useState<Errors>({});
  const [savingExpense, setSavingExpense] = useState(false);
  const [expenseForm, setExpenseForm] = useState({
    spent_at: formatLocalDate(),
    amount: "",
    expense_category_id: "",
    memo: "",
  });
  const [month, setMonth] = useState(formatLocalMonth());
  const [report, setReport] = useState<{
    total_amount: number;
    count: number;
    by_category: Array<{ category_id: number; category_name: string; amount: number; count: number }>;
    by_member: Array<{ user_id: number; name: string; email: string; amount: number; count: number }>;
  } | null>(null);

  const activeCategories = useMemo(() => categories.filter((category) => category.is_active), [categories]);
  const isAdmin = household?.role === "admin";
  const maxCategoryAmount = Math.max(...(report?.by_category ?? []).map((row) => Number(row.amount)), 0);
  const maxMemberAmount = Math.max(...(report?.by_member ?? []).map((row) => Number(row.amount)), 0);

  const loadBase = useCallback(async () => {
    setLoading(true);
    const [householdRes, categoriesRes, expensesRes] = await Promise.all([
      fetchHousehold(householdId),
      listExpenseCategories(),
      listHouseholdExpenses(householdId, { per_page: 50 }),
    ]);

    if (householdRes.error) {
      addToast({ variant: "destructive", title: "取得失敗", description: getApiErrorMessage(householdRes.error, "世帯を取得できませんでした") });
    } else {
      setHousehold(householdRes.data ?? null);
    }

    if (categoriesRes.data) {
      const sorted = categoriesRes.data.slice().sort((a, b) => a.sort_order - b.sort_order);
      setCategories(sorted);
      setExpenseForm((prev) => ({ ...prev, expense_category_id: prev.expense_category_id || String(sorted.find((c) => c.is_active)?.id ?? "") }));
    }

    if (expensesRes.data) setExpenses(expensesRes.data.data ?? []);
    setLoading(false);
  }, [addToast, householdId]);

  const loadMembers = useCallback(async () => {
    const { data, error } = await listHouseholdMembers(householdId);
    if (error) {
      if (error.status !== 403) {
        addToast({ variant: "destructive", title: "取得失敗", description: getApiErrorMessage(error, "メンバーを取得できませんでした") });
      }
      setMembers([]);
    } else {
      setMembers(data ?? []);
    }
  }, [addToast, householdId]);

  const loadReports = useCallback(async () => {
    const [monthlyRes, categoryRes, memberRes] = await Promise.all([
      fetchHouseholdMonthlyReport(householdId, month),
      fetchHouseholdCategoryReport(householdId, month),
      fetchHouseholdMemberReport(householdId, month),
    ]);

    if (monthlyRes.error || categoryRes.error || memberRes.error) {
      addToast({ variant: "destructive", title: "取得失敗", description: "世帯レポートを取得できませんでした" });
      setReport(null);
      return;
    }

    setReport({
      total_amount: monthlyRes.data?.total_amount ?? 0,
      count: monthlyRes.data?.count ?? 0,
      by_category: categoryRes.data?.by_category ?? [],
      by_member: memberRes.data?.by_member ?? [],
    });
  }, [addToast, householdId, month]);

  useEffect(() => {
    void Promise.resolve().then(loadBase);
  }, [loadBase]);

  useEffect(() => {
    if (!household) return;
    void Promise.resolve().then(async () => {
      if (household.role === "admin") await loadMembers();
      await loadReports();
    });
  }, [household, loadMembers, loadReports]);

  const handleInvite = async (event: React.FormEvent) => {
    event.preventDefault();
    setSavingInvite(true);
    setInviteUrl(null);
    const { data, error, sessionExpired } = await inviteHouseholdMember(householdId, inviteEmail);
    setSavingInvite(false);

    if (sessionExpired) return;
    if (error) {
      addToast({ variant: "destructive", title: "招待失敗", description: getApiErrorMessage(error, "招待を作成できませんでした") });
      return;
    }

    setInviteEmail("");
    setInviteUrl(data?.invite_url ?? null);
    addToast({ title: "招待を作成しました" });
  };

  const handleCreateExpense = async (event: React.FormEvent) => {
    event.preventDefault();
    setCreateErrors({});
    const amount = Number(expenseForm.amount);
    if (!expenseForm.expense_category_id || !expenseForm.spent_at || !Number.isInteger(amount) || amount < 1) {
      setCreateErrors({ amount: ["1以上の整数を入力してください"] });
      return;
    }

    setSavingExpense(true);
    const { error, sessionExpired } = await createExpense(
      {
        expense_category_id: Number(expenseForm.expense_category_id),
        spent_at: expenseForm.spent_at,
        amount,
        memo: expenseForm.memo || null,
      },
      idempotencyKeyRef.current,
    );
    setSavingExpense(false);

    if (sessionExpired) return;
    if (error?.status === 422 && "errors" in error) {
      setCreateErrors(error.errors);
      return;
    }
    if (error) {
      addToast({ variant: "destructive", title: "登録失敗", description: getApiErrorMessage(error, "世帯支出を登録できませんでした") });
      return;
    }

    idempotencyKeyRef.current = crypto.randomUUID();
    setExpenseForm({ spent_at: formatLocalDate(), amount: "", expense_category_id: String(activeCategories[0]?.id ?? ""), memo: "" });
    await loadBase();
    await loadReports();
    addToast({ title: "世帯支出を登録しました" });
  };

  const handleRemoveMember = async (member: HouseholdMember) => {
    if (!window.confirm(`${member.user?.name ?? member.user_id} を世帯から削除しますか？`)) return;
    const { error, sessionExpired } = await removeHouseholdMember(householdId, member.id);
    if (sessionExpired) return;
    if (error) {
      addToast({ variant: "destructive", title: "削除失敗", description: getApiErrorMessage(error, "メンバーを削除できませんでした") });
      return;
    }
    await loadMembers();
  };

  const handleDeleteHousehold = async () => {
    if (!household) return;
    if (!window.confirm(`${household.name} を削除しますか？支出や予算の履歴は保持されます。`)) return;

    setDeletingHousehold(true);
    const { error, sessionExpired } = await deleteHousehold(householdId);
    setDeletingHousehold(false);

    if (sessionExpired) return;
    if (error) {
      addToast({ variant: "destructive", title: "削除失敗", description: getApiErrorMessage(error, "世帯を削除できませんでした") });
      return;
    }

    addToast({ title: "世帯を削除しました" });
    router.push("/households");
  };

  const fieldError = (errors: Errors, key: string) => errors?.[key]?.[0];

  if (loading) {
    return <Skeleton className="h-96 w-full" />;
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Household</p>
          <h1 className="text-3xl font-semibold text-slate-900">{household?.name ?? "世帯"}</h1>
          <p className="text-sm text-slate-600">{isAdmin ? "管理者" : "メンバー"}</p>
        </div>
        <div className="flex items-center gap-3">
          <Badge className="bg-emerald-50 text-emerald-700">ID {householdId}</Badge>
          {isAdmin && (
            <Button
              type="button"
              variant="outline"
              className="border-rose-200 text-rose-700 hover:bg-rose-50"
              onClick={handleDeleteHousehold}
              disabled={deletingHousehold}
            >
              {deletingHousehold ? "削除中..." : "世帯を削除"}
            </Button>
          )}
        </div>
      </header>

      {isAdmin && (
        <section className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="mb-4 text-xl font-semibold text-slate-900">メンバー招待</h2>
            <form onSubmit={handleInvite} className="space-y-4">
              <Label className="space-y-2">
                <span className="text-sm font-medium text-slate-800">メールアドレス</span>
                <Input type="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} placeholder="member@example.com" />
              </Label>
              <Button type="submit" disabled={savingInvite}>{savingInvite ? "招待中..." : "招待する"}</Button>
              {inviteUrl && <p className="break-all rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">{inviteUrl}</p>}
            </form>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="mb-4 text-xl font-semibold text-slate-900">メンバー</h2>
            <div className="divide-y divide-slate-100">
              {members.map((member) => (
                <div key={member.id} className="flex items-center justify-between py-3 text-sm">
                  <div>
                    <p className="font-semibold text-slate-900">{member.user?.name ?? member.user_id}</p>
                    <p className="text-slate-500">{member.user?.email} / {member.role}</p>
                  </div>
                  <Button variant="outline" onClick={() => handleRemoveMember(member)} disabled={member.role === "admin"}>削除</Button>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-4 text-xl font-semibold text-slate-900">世帯支出を登録</h2>
        <form onSubmit={handleCreateExpense} className="grid gap-4 lg:grid-cols-5">
          <Label className="space-y-2">
            <span className="text-sm font-medium text-slate-800">カテゴリ</span>
            <select className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm" value={expenseForm.expense_category_id} onChange={(event) => setExpenseForm((prev) => ({ ...prev, expense_category_id: event.target.value }))}>
              {activeCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </Label>
          <Label className="space-y-2">
            <span className="text-sm font-medium text-slate-800">日付</span>
            <Input type="date" value={expenseForm.spent_at} onChange={(event) => setExpenseForm((prev) => ({ ...prev, spent_at: event.target.value }))} />
          </Label>
          <Label className="space-y-2">
            <span className="text-sm font-medium text-slate-800">金額</span>
            <Input inputMode="numeric" value={expenseForm.amount} onChange={(event) => setExpenseForm((prev) => ({ ...prev, amount: event.target.value }))} />
            {fieldError(createErrors, "amount") && <p className="text-sm text-rose-600">{fieldError(createErrors, "amount")}</p>}
          </Label>
          <Label className="space-y-2 lg:col-span-2">
            <span className="text-sm font-medium text-slate-800">メモ</span>
            <Textarea rows={2} value={expenseForm.memo} onChange={(event) => setExpenseForm((prev) => ({ ...prev, memo: event.target.value }))} />
          </Label>
          <div className="lg:col-span-5">
            <Button type="submit" disabled={savingExpense}>{savingExpense ? "保存中..." : "世帯支出として保存"}</Button>
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-semibold text-slate-900">世帯支出一覧</h2>
          <Badge className="bg-slate-100 text-slate-700">{expenses.length} 件</Badge>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>日付</TableHead>
                <TableHead>カテゴリ</TableHead>
                <TableHead>登録者</TableHead>
                <TableHead className="text-right">金額</TableHead>
                <TableHead>メモ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {expenses.map((expense) => (
                <TableRow key={expense.id}>
                  <TableCell>{expense.spent_at}</TableCell>
                  <TableCell>{expense.category?.name ?? expense.expense_category_id}</TableCell>
                  <TableCell>{expense.user?.name ?? "-"}</TableCell>
                  <TableCell className="text-right">¥{expense.amount.toLocaleString()}</TableCell>
                  <TableCell>{expense.memo ?? ""}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>

      <section className="space-y-5 rounded-2xl border border-slate-300 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">世帯レポート</h2>
            <p className="text-sm text-slate-600">月次合計、カテゴリ別、登録者別を表示します。</p>
          </div>
          <Label className="space-y-2">
            <span className="text-sm font-medium text-slate-800">月</span>
            <Input type="month" value={month} onChange={(event) => setMonth(event.target.value)} />
          </Label>
        </div>
        <div className="grid gap-4 lg:grid-cols-[0.9fr,1.1fr,1.1fr]">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5">
            <p className="text-sm font-semibold text-emerald-800">月次合計</p>
            <p className="mt-3 text-3xl font-semibold text-slate-950">
              ¥{(report?.total_amount ?? 0).toLocaleString()}
            </p>
            <p className="mt-1 text-sm font-medium text-slate-700">{report?.count ?? 0} 件</p>
          </div>

          <div className="rounded-xl border border-sky-200 bg-sky-50 p-4">
            <p className="mb-3 text-sm font-semibold text-sky-900">カテゴリ別</p>
            <div className="space-y-2">
              {(report?.by_category ?? []).length === 0 ? (
                <p className="rounded-lg bg-white px-3 py-3 text-sm text-slate-600">データがありません</p>
              ) : (
                (report?.by_category ?? []).map((row) => {
                  const amount = Number(row.amount);
                  const width = maxCategoryAmount > 0 ? Math.max((amount / maxCategoryAmount) * 100, 8) : 0;

                  return (
                    <div key={row.category_id} className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <span className="font-medium text-slate-800">{row.category_name}</span>
                        <span className="font-semibold text-slate-950">¥{amount.toLocaleString()}</span>
                      </div>
                      <div className="mt-2 h-2 rounded-full bg-slate-100">
                        <div className="h-2 rounded-full bg-sky-600" style={{ width: `${width}%` }} />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <p className="mb-3 text-sm font-semibold text-amber-900">登録者別</p>
            <div className="space-y-2">
              {(report?.by_member ?? []).length === 0 ? (
                <p className="rounded-lg bg-white px-3 py-3 text-sm text-slate-600">データがありません</p>
              ) : (
                (report?.by_member ?? []).map((row) => {
                  const amount = Number(row.amount);
                  const width = maxMemberAmount > 0 ? Math.max((amount / maxMemberAmount) * 100, 8) : 0;

                  return (
                    <div key={row.user_id} className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <span className="font-medium text-slate-800">{row.name}</span>
                        <span className="font-semibold text-slate-950">¥{amount.toLocaleString()}</span>
                      </div>
                      <div className="mt-2 h-2 rounded-full bg-slate-100">
                        <div className="h-2 rounded-full bg-amber-600" style={{ width: `${width}%` }} />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
