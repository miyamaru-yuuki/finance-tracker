"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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
  useToast,
} from "../expenses/ui-kit";
import { ExpenseCategory } from "../../lib/api-types";
import { fetchMe, fetchSummary, listExpenseCategories } from "../../lib/api";
import { formatLocalMonth } from "../../lib/date";

type SummaryResponse = Awaited<ReturnType<typeof fetchSummary>>["data"];

const currentMonth = () => formatLocalMonth();

export default function ReportsPage() {
  const router = useRouter();
  const { addToast } = useToast();

  const [authChecked, setAuthChecked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<SummaryResponse>(null);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [filters, setFilters] = useState<{ month: string; category_id: string }>({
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
      addToast({ variant: "destructive", title: "カテゴリ取得失敗", description: error.message });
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
    const categoryIdNum = filters.category_id ? Number(filters.category_id) : undefined;
    const { data, error } = await fetchSummary(filters.month, categoryIdNum);
    if (error) {
      addToast({ variant: "destructive", title: "取得に失敗しました", description: error.message ?? "レポートを取得できませんでした" });
      setSummary(null);
    } else {
      setSummary(data ?? null);
    }
    setLoading(false);
  }, [addToast, filters.category_id, filters.month]);

  useEffect(() => {
    (async () => {
      const { error } = await fetchMe();
      if (error?.status === 401) {
        router.replace("/login");
        return;
      }
      setAuthChecked(true);
    })();
  }, [router]);

  useEffect(() => {
    if (!authChecked) return;
    void (async () => {
      await Promise.all([loadCategories(), loadSummary()]);
    })();
  }, [authChecked, loadCategories, loadSummary]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadSummary();
  };

  const totalAmount = summary?.total_amount ?? 0;
  const totalCount = summary?.count ?? 0;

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
            onClick={() => setFilters({ month: currentMonth(), category_id: "" })}
          >
            今月にリセット
          </Button>
        </div>
      </form>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="col-span-2">
          <CardHeader>
            <CardTitle>合計</CardTitle>
            <CardDescription>{filters.month} の支出合計</CardDescription>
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
    </div>
  );
}
