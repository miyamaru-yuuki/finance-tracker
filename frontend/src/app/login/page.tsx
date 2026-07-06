"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { login } from "../../lib/api";
import { Button, Input, Label, useToast } from "@/components/ui-kit";

export default function LoginPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setLoading(true);
    const { error, sessionExpired } = await login(email, password);
    setLoading(false);

    if (sessionExpired) return;
    if (error?.status === 422) {
      setErrors({ credentials: "メールアドレスまたはパスワードが違います" });
      addToast({ variant: "destructive", title: "ログイン失敗", description: "認証情報を確認してください" });
      return;
    }
    if (error) {
      addToast({ variant: "destructive", title: "ログイン失敗", description: error.message });
      return;
    }

    addToast({ title: "ログインしました" });
    router.push("/expenses");
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(circle_at_top_left,#d1fae5_0,#f8fafc_38%,#e2e8f0_100%)] px-4 py-10">
      <div className="w-full max-w-md overflow-hidden rounded-lg border border-slate-200/80 bg-white shadow-2xl shadow-slate-300/50">
        <div className="border-b border-slate-100 bg-slate-950 px-8 py-7 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-emerald-400 text-lg font-black text-slate-950 shadow-lg shadow-emerald-950/30">
              ¥
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-200">Finance Tracker</p>
              <h1 className="text-xl font-bold text-white">ログイン</h1>
            </div>
          </div>
          <p className="mt-4 text-sm leading-6 text-slate-300">メールアドレスとパスワードを入力してください。</p>
        </div>
        <div className="space-y-6 p-8">
        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="space-y-2">
            <Label htmlFor="email">メールアドレス</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">パスワード</Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          {errors.credentials && (
            <p className="text-sm text-red-600">{errors.credentials}</p>
          )}

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "送信中..." : "ログイン"}
          </Button>
        </form>
        </div>
      </div>
    </div>
  );
}
