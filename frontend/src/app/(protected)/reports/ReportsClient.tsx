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
  Input,
  Label,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui-kit";
import { ExpenseCategory } from "../../../lib/api-types";
import type { BudgetSummary } from "../../../lib/api";
import type { ReportSummary } from "../../../lib/server-api";
import { formatLocalMonth } from "../../../lib/date";

const currentMonth = () => formatLocalMonth();

type ReportFilters = { month: string; category_id: string };
type ReportsClientProps = {
  initialSummary: ReportSummary | null;
  initialBudgetSummary: BudgetSummary | null;
  initialCategories: ExpenseCategory[];
  initialFilters: ReportFilters;
  initialSummaryError?: string | null;
  initialBudgetSummaryError?: string | null;
  initialCategoriesError?: string | null;
};

export function ReportsClient({
  initialSummary,
  initialBudgetSummary,
  initialCategories,
  initialFilters,
  initialSummaryError = null,
  initialBudgetSummaryError = null,
  initialCategoriesError = null,
}: ReportsClientProps) {
  const router = useRouter();
  const summary = initialSummary;
  const budgetSummary = initialBudgetSummary;
  const categories = initialCategories;
  const loading = false;
  const budgetLoading = false;
  const [filters, setFilters] = useState<ReportFilters>(initialFilters);
  const appliedFilters = initialFilters;

  const activeCategories = useMemo(
    () => categories.filter((c) => c.is_active),
    [categories],
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigateWithFilters(filters);
  };

  const navigateWithFilters = (nextFilters: ReportFilters) => {
    const params = new URLSearchParams();
    if (nextFilters.month) params.set("month", nextFilters.month);
    if (nextFilters.category_id) params.set("category_id", nextFilters.category_id);
    const qs = params.toString();
    router.push(qs ? `/reports?${qs}` : "/reports");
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
            disabled={Boolean(initialCategoriesError)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm"
          >
            <option value="">すべて</option>
            {activeCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {initialCategoriesError && <p className="text-xs font-medium text-red-600">{initialCategoriesError}</p>}
        </Label>
        <div className="flex items-end justify-start gap-3">
          <Button type="submit">表示</Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              const nextFilters = { month: currentMonth(), category_id: "" };
              setFilters(nextFilters);
              navigateWithFilters(nextFilters);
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
            ) : initialSummaryError ? (
              <p className="text-sm text-red-600">{initialSummaryError}</p>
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
            ) : initialBudgetSummaryError ? (
              <p className="text-sm text-red-600">{initialBudgetSummaryError}</p>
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
            ) : initialBudgetSummaryError ? (
              <p className="text-sm text-red-600">{initialBudgetSummaryError}</p>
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
