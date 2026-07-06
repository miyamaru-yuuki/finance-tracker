"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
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
import type { AuditLog } from "../../../lib/api";
import { listAuditLogs } from "../../../lib/api";

const actionOptions = [
  "auth.login.succeeded",
  "auth.login.failed",
  "auth.logout",
  "auth.token.issued",
  "auth.token.failed",
  "expense.created",
  "expense.updated",
  "expense.deleted",
  "expense.submitted",
  "expense.approved",
  "expense.rejected",
  "category.created",
  "category.updated",
  "category.deleted",
  "category.fixed.created",
  "budget.created",
  "budget.updated",
  "budget.deleted",
];

const targetTypeOptions = ["User", "Expense", "ExpenseCategory", "Budget", "Auth", "System"];
const perPage = 20;

type AuditLogMeta = {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
};

type AuditLogsClientProps = {
  isAdmin: boolean;
  initialLogs: AuditLog[];
  initialMeta: AuditLogMeta;
  initialError?: string | null;
};

const actionLabel = (action: string) =>
  ({
    "auth.login.succeeded": "ログイン成功",
    "auth.login.failed": "ログイン失敗",
    "auth.logout": "ログアウト",
    "auth.token.issued": "APIトークン発行",
    "auth.token.failed": "APIトークン失敗",
    "expense.created": "支出作成",
    "expense.updated": "支出更新",
    "expense.deleted": "支出削除",
    "expense.submitted": "支出申請",
    "expense.approved": "支出承認",
    "expense.rejected": "支出却下",
    "category.created": "カテゴリ作成",
    "category.updated": "カテゴリ更新",
    "category.deleted": "カテゴリ削除",
    "category.fixed.created": "固定カテゴリ作成",
    "budget.created": "予算作成",
    "budget.updated": "予算更新",
    "budget.deleted": "予算削除",
  })[action] ?? action;

const getApiErrorMessage = (error: unknown, fallback: string) =>
  error && typeof error === "object" && "message" in error && typeof error.message === "string"
    ? error.message
    : fallback;

const formatDateTime = (value: string) =>
  new Intl.DateTimeFormat("ja-JP", {
    dateStyle: "medium",
    timeStyle: "medium",
  }).format(new Date(value));

const compactJson = (value: Record<string, unknown> | null) =>
  value ? JSON.stringify(value, null, 2) : "";

const toApiDateTime = (value: string, endOfMinute = false) => {
  if (!value) return "";

  const date = new Date(value);
  if (endOfMinute) {
    date.setSeconds(59, 999);
  }

  return date.toISOString();
};

export function AuditLogsClient({
  isAdmin,
  initialLogs,
  initialMeta,
  initialError = null,
}: AuditLogsClientProps) {
  const { addToast } = useToast();
  const firstFilterEffect = useRef(true);
  const [logs, setLogs] = useState<AuditLog[]>(initialLogs);
  const [loading, setLoading] = useState(false);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [filters, setFilters] = useState({
    action: "",
    target_type: "",
    actor_id: "",
    from: "",
    to: "",
  });
  const [appliedFilters, setAppliedFilters] = useState(filters);
  const [meta, setMeta] = useState(initialMeta);

  const loadLogs = useCallback(async (page = 1) => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const { data, error, sessionExpired } = await listAuditLogs({
      page,
      per_page: perPage,
      action: appliedFilters.action,
      target_type: appliedFilters.target_type,
      actor_id: appliedFilters.actor_id ? Number(appliedFilters.actor_id) : undefined,
      from: toApiDateTime(appliedFilters.from),
      to: toApiDateTime(appliedFilters.to, true),
    });

    if (sessionExpired) return;
    if (error) {
      addToast({
        variant: "destructive",
        title: "操作ログ取得失敗",
        description: getApiErrorMessage(error, "操作ログを取得できませんでした"),
      });
      setLogs([]);
    } else {
      setLogs(data?.data ?? []);
      setMeta(data?.meta ?? {
        current_page: page,
        last_page: 1,
        per_page: perPage,
        total: 0,
      });
    }

    setLoading(false);
  }, [addToast, appliedFilters, isAdmin]);

  useEffect(() => {
    if (firstFilterEffect.current) {
      firstFilterEffect.current = false;
      return;
    }

    const timer = window.setTimeout(() => {
      void loadLogs(1);
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadLogs]);

  useEffect(() => {
    if (!initialError) return;
    addToast({
      variant: "destructive",
      title: "操作ログ取得失敗",
      description: initialError,
    });
  }, [addToast, initialError]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedFilters({ ...filters });
    setExpandedId(null);
  };

  if (!isAdmin) {
    return (
      <div className="space-y-4">
        <header className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Audit Logs</p>
          <h1 className="text-3xl font-semibold text-slate-900">操作ログ</h1>
        </header>
        <Card>
          <CardContent className="py-8 text-sm text-slate-600">
            操作ログは管理者のみ閲覧できます。
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Audit Logs</p>
        <h1 className="text-3xl font-semibold text-slate-900">操作ログ</h1>
        <p className="text-sm text-slate-600">認証とデータ変更操作の履歴を確認できます。</p>
      </header>

      <form onSubmit={handleSubmit} className="grid gap-4 rounded-lg border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-5">
        <Label className="space-y-2">
          <span className="text-sm font-medium text-slate-800">操作</span>
          <select
            value={filters.action}
            onChange={(e) => setFilters((prev) => ({ ...prev, action: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm"
          >
            <option value="">すべて</option>
            {actionOptions.map((action) => (
              <option key={action} value={action}>
                {actionLabel(action)}
              </option>
            ))}
          </select>
        </Label>
        <Label className="space-y-2">
          <span className="text-sm font-medium text-slate-800">対象</span>
          <select
            value={filters.target_type}
            onChange={(e) => setFilters((prev) => ({ ...prev, target_type: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm"
          >
            <option value="">すべて</option>
            {targetTypeOptions.map((targetType) => (
              <option key={targetType} value={targetType}>
                {targetType}
              </option>
            ))}
          </select>
        </Label>
        <Label className="space-y-2">
          <span className="text-sm font-medium text-slate-800">ユーザーID</span>
          <Input
            type="number"
            min="1"
            value={filters.actor_id}
            onChange={(e) => setFilters((prev) => ({ ...prev, actor_id: e.target.value }))}
            placeholder="例: 1"
          />
        </Label>
        <Label className="space-y-2">
          <span className="text-sm font-medium text-slate-800">開始日時</span>
          <Input
            type="datetime-local"
            value={filters.from}
            onChange={(e) => setFilters((prev) => ({ ...prev, from: e.target.value }))}
          />
        </Label>
        <Label className="space-y-2">
          <span className="text-sm font-medium text-slate-800">終了日時</span>
          <Input
            type="datetime-local"
            value={filters.to}
            onChange={(e) => setFilters((prev) => ({ ...prev, to: e.target.value }))}
          />
        </Label>
        <div className="flex items-end gap-3 md:col-span-5">
          <Button type="submit">絞り込み</Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              const nextFilters = { action: "", target_type: "", actor_id: "", from: "", to: "" };
              setFilters(nextFilters);
              setAppliedFilters(nextFilters);
              setExpandedId(null);
            }}
          >
            リセット
          </Button>
        </div>
      </form>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>履歴</CardTitle>
              <CardDescription>{meta.total.toLocaleString()}件</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={loading || meta.current_page <= 1}
                onClick={() => void loadLogs(meta.current_page - 1)}
              >
                前へ
              </Button>
              <span className="text-sm text-slate-600">
                {meta.current_page} / {meta.last_page}
              </span>
              <Button
                type="button"
                variant="outline"
                disabled={loading || meta.current_page >= meta.last_page}
                onClick={() => void loadLogs(meta.current_page + 1)}
              >
                次へ
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 6 }).map((_, index) => (
                <Skeleton key={index} className="h-12 w-full" />
              ))}
            </div>
          ) : logs.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
              条件に一致する操作ログはありません。
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>日時</TableHead>
                    <TableHead>操作</TableHead>
                    <TableHead>ユーザー</TableHead>
                    <TableHead>対象</TableHead>
                    <TableHead>通信</TableHead>
                    <TableHead className="text-right">詳細</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((log) => (
                    <Fragment key={log.id}>
                      <TableRow>
                        <TableCell className="whitespace-nowrap text-sm text-slate-700">
                          {formatDateTime(log.created_at)}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{actionLabel(log.action)}</Badge>
                          <div className="mt-1 text-xs text-slate-500">{log.action}</div>
                        </TableCell>
                        <TableCell className="text-sm">
                          {log.actor ? (
                            <div>
                              <div className="font-medium text-slate-900">{log.actor.name}</div>
                              <div className="text-xs text-slate-500">{log.actor.email}</div>
                            </div>
                          ) : (
                            <span className="text-slate-500">未認証</span>
                          )}
                        </TableCell>
                        <TableCell className="text-sm text-slate-700">
                          {log.target_type} #{log.target_id}
                        </TableCell>
                        <TableCell className="text-sm text-slate-700">
                          <div>{log.method ?? "-"} {log.path ?? "-"}</div>
                          <div className="text-xs text-slate-500">
                            {log.status_code ?? "-"} / {log.ip ?? "-"}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => setExpandedId((current) => current === log.id ? null : log.id)}
                          >
                            {expandedId === log.id ? "閉じる" : "表示"}
                          </Button>
                        </TableCell>
                      </TableRow>
                      {expandedId === log.id ? (
                        <TableRow key={`${log.id}-detail`}>
                          <TableCell colSpan={6} className="bg-slate-50">
                            <div className="grid gap-4 lg:grid-cols-3">
                              <DetailBlock title="Before" value={compactJson(log.before)} />
                              <DetailBlock title="After" value={compactJson(log.after)} />
                              <DetailBlock title="Metadata" value={compactJson(log.metadata)} />
                            </div>
                            <div className="mt-3 text-xs text-slate-500">
                              Request ID: {log.request_id ?? "-"} / User-Agent: {log.user_agent ?? "-"}
                            </div>
                          </TableCell>
                        </TableRow>
                      ) : null}
                    </Fragment>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function DetailBlock({ title, value }: { title: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-3">
      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</div>
      <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-700">
        {value || "-"}
      </pre>
    </div>
  );
}
