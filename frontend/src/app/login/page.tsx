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
    const { error } = await login(email, password);
    setLoading(false);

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
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-slate-50 via-white to-slate-100 px-4">
      <div className="w-full max-w-md space-y-6 rounded-2xl border border-slate-200 bg-white/95 p-8 shadow-lg shadow-emerald-50 backdrop-blur">
        <div className="space-y-2 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-100 text-lg font-semibold text-emerald-700">
            ¥
          </div>
          <h1 className="text-2xl font-bold text-slate-900">ログイン</h1>
          <p className="text-sm text-slate-600">メールアドレスとパスワードを入力してください。</p>
        </div>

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
  );
}
