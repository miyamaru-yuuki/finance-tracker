// "use client" because it uses usePathname and client-side state.
"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { fetchMe, logout } from "../../lib/api";

type NavItem = {
  label: string;
  href?: string;
  comingSoon?: boolean;
};

const navItems: NavItem[] = [
  { label: "ダッシュボード", href: "/" },
  { label: "支出", href: "/expenses" },
  { label: "カテゴリ", href: "/categories" },
  { label: "レポート", href: "/reports" },
  { label: "設定", comingSoon: true },
];

export function LayoutShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [user, setUser] = useState<{ id: number; name: string; email: string } | null>(null);
  const [authResolved, setAuthResolved] = useState(false);

  const items = useMemo(
    () =>
      navItems.map((item) => {
        const active = item.href ? isActive(pathname, item.href) : false;
        return { ...item, active };
      }),
    [pathname],
  );

  useEffect(() => {
    let active = true;
    const loadUser = async () => {
      const { data } = await fetchMe();
      if (!active) return;
      setUser(data ?? null);
      setAuthResolved(true);
    };
    loadUser();
    return () => {
      active = false;
    };
  }, [pathname]);

  const handleLogout = async () => {
    try {
      setLoggingOut(true);
      await logout();
      setUser(null);
    } finally {
      setLoggingOut(false);
      router.push("/login");
    }
  };

  const isLoginPage = pathname === "/login";
  const showNavigation = !isLoginPage && authResolved && user !== null;

  if (!showNavigation) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen bg-gray-50 md:pl-64">
      {/* Fixed sidebar for desktop */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-slate-200 bg-white md:block">
        <div className="flex h-full flex-col">
          <div className="flex items-center gap-3 px-5 py-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-base font-semibold text-emerald-700">
              ¥
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-slate-500">Finance Tracker</p>
              <p className="text-base font-semibold text-slate-900">ワークスペース</p>
            </div>
          </div>
          <nav className="flex-1 space-y-1 px-3">
            {items.map((item) =>
              item.href ? (
                <Link
                  key={item.label}
                  href={item.href}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
                    item.active
                      ? "bg-emerald-50 text-emerald-700 font-semibold border-l-2 border-emerald-400"
                      : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <span className="inline-block h-2 w-2 rounded-full bg-current opacity-70" />
                  {item.label}
                </Link>
              ) : (
                <button
                  key={item.label}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-400"
                  disabled
                  aria-disabled="true"
                >
                  <span className="inline-block h-2 w-2 rounded-full bg-slate-300 opacity-70" />
                  {item.label}
                  <span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                    近日公開
                  </span>
                </button>
              ),
            )}
          </nav>
          <div className="px-3 pb-6">
            <button
              onClick={handleLogout}
              disabled={loggingOut}
              className="flex w-full items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-60"
            >
              {loggingOut ? "ログアウト中..." : "ログアウト"}
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <div className="md:pl-0">
        <div className="flex w-full flex-col md:hidden">
          <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-sm font-semibold text-emerald-700">
                  ¥
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-500">Finance Tracker</p>
                  <p className="text-base font-semibold text-slate-900">ワークスペース</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                {user?.name ? (
                  <div className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700">
                    {user.name}
                  </div>
                ) : null}
                <button
                  aria-label="メニューを開く"
                  onClick={() => setOpen(true)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold shadow-sm"
                >
                  ☰
                </button>
              </div>
            </div>
          </header>

          {/* Mobile drawer */}
          {open && (
            <div className="fixed inset-0 z-30">
              <div
                className="absolute inset-0 bg-black/30"
                onClick={() => setOpen(false)}
                aria-label="メニューを閉じる"
              />
              <div className="absolute inset-y-0 left-0 w-72 max-w-[80vw] bg-white shadow-xl">
                <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-sm font-semibold text-emerald-700">
                      ¥
                    </div>
                    <p className="text-sm font-semibold text-slate-900">メニュー</p>
                  </div>
                  <button
                    aria-label="メニューを閉じる"
                    onClick={() => setOpen(false)}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm"
                  >
                    ✕
                  </button>
                </div>
                <nav className="space-y-1 px-3 py-3">
                  {items.map((item) =>
                    item.href ? (
                      <Link
                        key={item.label}
                        href={item.href}
                        onClick={() => setOpen(false)}
                        className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
                          item.active
                            ? "bg-emerald-50 text-emerald-700 font-semibold border-l-2 border-emerald-400"
                            : "text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <span className="inline-block h-2 w-2 rounded-full bg-current opacity-70" />
                        {item.label}
                      </Link>
                    ) : (
                      <div
                        key={item.label}
                        className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-400"
                      >
                        <span className="inline-block h-2 w-2 rounded-full bg-slate-300 opacity-70" />
                        {item.label}
                        <span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                          近日公開
                        </span>
                      </div>
                    ),
                  )}
                </nav>
                <div className="px-3 py-3">
                  <button
                    onClick={() => {
                      setOpen(false);
                      handleLogout();
                    }}
                    disabled={loggingOut}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-60"
                  >
                    {loggingOut ? "ログアウト中..." : "ログアウト"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Main area */}
        <div className="flex-1">
          <div className="sticky top-0 z-10 hidden items-center justify-end border-b border-slate-200 bg-gray-50/90 px-8 py-3 backdrop-blur md:flex">
            {user?.name ? (
              <div className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm">
                {user.name}
              </div>
            ) : null}
          </div>
          <main className="px-4 py-6 md:px-8 md:py-8">
            <div className="mx-auto max-w-6xl">{children}</div>
          </main>
        </div>
      </div>
    </div>
  );
}

function isActive(path: string | null, href: string): boolean {
  if (!path) return false;
  if (href === "/") return path === "/";
  return path.startsWith(href);
}
