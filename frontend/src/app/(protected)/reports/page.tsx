"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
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
import { ExpenseCategory } from "../../../lib/api-types";
import { BudgetSummary, fetchBudgetSummary, fetchSummary, listExpenseCategories } from "../../../lib/api";
import { formatLocalMonth } from "../../../lib/date";

type SummaryResponse = Awaited<ReturnType<typeof fetchSummary>>["data"];

const currentMonth = () => formatLocalMonth();
const getApiErrorMessage = (error: unknown, fallback: string) =>
  error && typeof error === "object" && "message" in error && typeof error.message === "string"
    ? error.message
    : fallback;

export default function ReportsPage() {
  const { addToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [budgetLoading, setBudgetLoading] = useState(true);
  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [budgetSummary, setBudgetSummary] = useState<BudgetSummary | null>(null);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [filters, setFilters] = useState<{ month: string; category_id: string }>({
    month: currentMonth(),
    category_id: "",
  });
  const [appliedFilters, setAppliedFilters] = useState<{ month: string; category_id: string }>({
    month: currentMonth(),
    category_id: "",
  });

  const activeCategories = useMemo(
    () => categories.filter((c) => c.is_active),
    [categories],
  );

  const loadCategories = useCallback(async () => {
    const { data, error } = await listExpenseCategories();
    if (error) {
      addToast({ variant: "destructive", title: "カテゴリ取得失敗", description: getApiErrorMessage(error, "カテゴリを取得できませんでした") });
      return;
    }
    const sorted = (data ?? []).slice().sort((a, b) => {
      if (a.sort_order === b.sort_order) return a.name.localeCompare(b.name, "ja");
      return a.sort_order - b.sort_order;
    });
    setCategories(sorted);
  }, [addToast]);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    const categoryIdNum = appliedFilters.category_id ? Number(appliedFilters.category_id) : undefined;
    const { data, error } = await fetchSummary(appliedFilters.month, categoryIdNum);
    if (error) {
      addToast({ variant: "destructive", title: "取得に失敗しました", description: getApiErrorMessage(error, "レポートを取得できませんでした") });
      setSummary(null);
    } else {
      setSummary(data ?? null);
    }
    setLoading(false);
  }, [addToast, appliedFilters.category_id, appliedFilters.month]);

  const loadBudgetSummary = useCallback(async () => {
    setBudgetLoading(true);
    const { data, error } = await fetchBudgetSummary(appliedFilters.month);
    if (error) {
      addToast({ variant: "destructive", title: "予算比較の取得に失敗しました", description: getApiErrorMessage(error, "予算比較を取得できませんでした") });
      setBudgetSummary(null);
    } else {
      setBudgetSummary(data ?? null);
    }
    setBudgetLoading(false);
  }, [addToast, appliedFilters.month]);

  useEffect(() => {
    void (async () => {
      await loadCategories();
    })();
  }, [loadCategories]);

  useEffect(() => {
    void (async () => {
      await loadSummary();
    })();
  }, [loadSummary]);

  useEffect(() => {
    void (async () => {
      await loadBudgetSummary();
    })();
  }, [loadBudgetSummary]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedFilters({ ...filters });
  };

  const totalAmount = summary?.total_amount ?? 0;
  const totalCount = summary?.count ?? 0;
  const overBudgetCount = budgetSummary?.over_budget_count ?? 0;
  const warningCount = budgetSummary?.warning_count ?? 0;

  const alertBadgeClass = (level: "normal" | "warning" | "danger") =>
    ({
      normal: "bg-emerald-50 text-emerald-700",
      warning: "bg-amber-100 text-amber-800",
      danger: "bg-red-100 text-red-700",
    })[level];

  const alertLabel = (level: "normal" | "warning" | "danger") =>
    ({
      normal: "通常",
      warning: "しきい値到達",
      danger: "超過",
    })[level];

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Reports</p>
        <h1 className="text-3xl font-semibold text-slate-900">月次サマリー</h1>
        <p className="text-sm text-slate-600">月とカテゴリで絞り込み、合計と内訳を確認できます。</p>
      </header>

      <form onSubmit={handleSubmit} className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-3">
        <Label className="space-y-2">
          <span className="text-sm font-medium text-slate-800">月</span>
          <Input
            type="month"
            value={filters.month}
            onChange={(e) => setFilters((p) => ({ ...p, month: e.target.value }))}
          />
        </Label>
        <Label className="space-y-2">
          <span className="text-sm font-medium text-slate-800">カテゴリ（任意）</span>
          <select
            value={filters.category_id}
            onChange={(e) => setFilters((p) => ({ ...p, category_id: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm"
          >
            <option value="">すべて</option>
            {activeCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Label>
        <div className="flex items-end justify-start gap-3">
          <Button type="submit">表示</Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              const nextFilters = { month: currentMonth(), category_id: "" };
              setFilters(nextFilters);
              setAppliedFilters(nextFilters);
            }}
          >
            今月にリセット
          </Button>
        </div>
      </form>

      <div className="grid gap-4 lg:grid-cols-4">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>合計</CardTitle>
            <CardDescription>{appliedFilters.month} の支出合計</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-3">
                <Skeleton className="h-8 w-40" />
                <Skeleton className="h-4 w-24" />
              </div>
            ) : summary ? (
              <div className="space-y-1">
                <p className="text-3xl font-semibold text-slate-900">¥{totalAmount.toLocaleString()}</p>
                <p className="text-sm text-slate-600">{totalCount} 件</p>
              </div>
            ) : (
              <p className="text-sm text-slate-500">データがありません</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>超過カテゴリ</CardTitle>
            <CardDescription>予算を超えたカテゴリ数</CardDescription>
          </CardHeader>
          <CardContent>
            {budgetLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-8 w-20" />
                <Skeleton className="h-4 w-32" />
              </div>
            ) : (
              <div className="space-y-1">
                <p className={`text-3xl font-semibold ${overBudgetCount > 0 ? "text-red-700" : "text-slate-900"}`}>
                  {overBudgetCount}
                </p>
                <p className="text-sm text-slate-600">しきい値到達: {warningCount} 件</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>日別</CardTitle>
            <CardDescription>日ごとの合計金額</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-4 w-full" />
                ))}
              </div>
            ) : summary && summary.daily.length > 0 ? (
              <div className="space-y-2 text-sm text-slate-700">
                {summary.daily.map((d) => (
                  <div key={d.date} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
                    <span>{d.date}</span>
                    <span className="font-semibold">¥{d.amount.toLocaleString()}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500">データがありません</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>カテゴリ別内訳</CardTitle>
          <CardDescription>件数と金額の内訳</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : summary && summary.by_category.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>カテゴリ</TableHead>
                  <TableHead className="text-right">件数</TableHead>
                  <TableHead className="text-right">金額</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {summary.by_category.map((row) => (
                  <TableRow key={row.category_id}>
                    <TableCell className="flex items-center gap-2 text-slate-800">
                      <Badge className="bg-emerald-50 text-emerald-700">{row.category_name || "未分類"}</Badge>
                    </TableCell>
                    <TableCell className="text-right text-sm text-slate-700">{row.count}</TableCell>
                    <TableCell className="text-right text-sm font-semibold text-slate-900">¥{row.amount.toLocaleString()}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-sm text-slate-500">データがありません</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>予算対実績</CardTitle>
          <CardDescription>予算未設定カテゴリは予算金額を未設定として表示します。</CardDescription>
        </CardHeader>
        <CardContent>
          {budgetLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : budgetSummary && budgetSummary.by_category.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>カテゴリ</TableHead>
                  <TableHead className="text-right">予算</TableHead>
                  <TableHead className="text-right">実績</TableHead>
                  <TableHead className="text-right">残額</TableHead>
                  <TableHead className="text-right">消化率</TableHead>
                  <TableHead className="text-right">しきい値</TableHead>
                  <TableHead className="text-right">状態</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {budgetSummary.by_category.map((row) => (
                  <TableRow key={row.category_id}>
                    <TableCell>
                      <Badge className="bg-slate-100 text-slate-700">{row.category_name}</Badge>
                    </TableCell>
                    <TableCell className="text-right text-sm text-slate-700">
                      {row.budget_amount === null ? "未設定" : `¥${row.budget_amount.toLocaleString()}`}
                    </TableCell>
                    <TableCell className="text-right text-sm font-semibold text-slate-900">
                      ¥{row.spent_amount.toLocaleString()}
                    </TableCell>
                    <TableCell className={`text-right text-sm font-semibold ${row.remaining_amount !== null && row.remaining_amount < 0 ? "text-red-700" : "text-slate-700"}`}>
                      {row.remaining_amount === null ? "-" : `¥${row.remaining_amount.toLocaleString()}`}
                    </TableCell>
                    <TableCell className="text-right text-sm text-slate-700">
                      {row.usage_rate === null ? "-" : `${row.usage_rate.toFixed(1)}%`}
                    </TableCell>
                    <TableCell className="text-right text-sm text-slate-700">
                      {row.alert_threshold === null ? "-" : `${row.alert_threshold}%`}
                    </TableCell>
                    <TableCell className="text-right">
                      <Badge className={alertBadgeClass(row.alert_level)}>{alertLabel(row.alert_level)}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-sm text-slate-500">予算または支出のあるカテゴリがありません。</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
