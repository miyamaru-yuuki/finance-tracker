"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button, Input, Label, Skeleton, useToast } from "@/components/ui-kit";
import { Household } from "../../../lib/api-types";
import { createHousehold, listHouseholds } from "../../../lib/api";

const getApiErrorMessage = (error: unknown, fallback: string) =>
  error && typeof error === "object" && "errors" in error && error.errors && typeof error.errors === "object" && "name" in error.errors && Array.isArray(error.errors.name)
    ? error.errors.name[0]
    : error && typeof error === "object" && "message" in error && typeof error.message === "string"
      ? error.message
      : fallback;

export default function HouseholdsPage() {
  const { addToast } = useToast();
  const [households, setHouseholds] = useState<Household[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);

  const loadHouseholds = useCallback(async () => {
    setLoading(true);
    const { data, error } = await listHouseholds();
    if (error) {
      addToast({ variant: "destructive", title: "取得失敗", description: getApiErrorMessage(error, "世帯を取得できませんでした") });
      setHouseholds([]);
    } else {
      setHouseholds(data ?? []);
    }
    setLoading(false);
  }, [addToast]);

  useEffect(() => {
    void Promise.resolve().then(loadHouseholds);
  }, [loadHouseholds]);

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      addToast({ variant: "destructive", title: "入力エラー", description: "世帯名を入力してください" });
      return;
    }

    setSaving(true);
    const { error, sessionExpired } = await createHousehold({ name: name.trim() });
    setSaving(false);

    if (sessionExpired) return;
    if (error) {
      addToast({ variant: "destructive", title: "作成失敗", description: getApiErrorMessage(error, "世帯を作成できませんでした") });
      return;
    }

    setName("");
    await loadHouseholds();
    addToast({ title: "世帯を作成しました" });
  };

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Households</p>
        <h1 className="text-3xl font-semibold text-slate-900">世帯管理</h1>
        <p className="text-sm text-slate-600">家族で共有する支出とレポートを管理します。</p>
      </header>

      <form onSubmit={handleCreate} className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-[1fr_auto]">
        <Label className="space-y-2">
          <span className="text-sm font-medium text-slate-800">世帯名</span>
          <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="山田家" />
        </Label>
        <div className="flex items-end">
          <Button type="submit" disabled={saving}>{saving ? "作成中..." : "世帯を作成"}</Button>
        </div>
      </form>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-semibold text-slate-900">参加中の世帯</h2>
          <span className="text-sm text-slate-500">{households.length} 件</span>
        </div>
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, index) => <Skeleton key={index} className="h-14 w-full" />)}
          </div>
        ) : households.length === 0 ? (
          <p className="rounded-xl bg-slate-50 px-4 py-6 text-sm text-slate-600">まだ世帯がありません。</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {households.map((household) => (
              <Link key={household.id} href={`/households/${household.id}`} className="flex items-center justify-between py-4 text-sm hover:bg-slate-50">
                <div>
                  <p className="font-semibold text-slate-900">{household.name}</p>
                  <p className="text-slate-500">{household.role === "admin" ? "管理者" : "メンバー"}</p>
                </div>
                <span className="text-emerald-700">詳細</span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
