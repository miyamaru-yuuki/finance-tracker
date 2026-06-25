// "use client" because it uses usePathname and client-side state.
"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { logout } from "../../lib/api";
import type { AuthUser } from "../auth/AuthProvider";

type NavItem = {
  label: string;
  href?: string;
  icon: string;
  comingSoon?: boolean;
  adminOnly?: boolean;
};

const navItems: NavItem[] = [
  { label: "支出", href: "/expenses", icon: "EX" },
  { label: "カテゴリ", href: "/categories", icon: "CA" },
  { label: "予算", href: "/budgets", icon: "BU" },
  { label: "レポート", href: "/reports", icon: "RP" },
  { label: "世帯", href: "/households", icon: "HH" },
  { label: "操作ログ", href: "/audit-logs", icon: "LG", adminOnly: true },
];

export function LayoutShell({
  children,
  user,
}: {
  children: React.ReactNode;
  user: AuthUser;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const items = useMemo(
    () =>
      navItems
        .filter((item) => !item.adminOnly || user.is_admin)
        .map((item) => {
          const active = item.href ? isActive(pathname, item.href) : false;
          return { ...item, active };
        }),
    [pathname, user.is_admin],
  );

  const handleLogout = async () => {
    try {
      setLoggingOut(true);
      await logout();
    } finally {
      setLoggingOut(false);
      router.push("/login");
    }
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,#ecfdf5_0,#f8fafc_34%,#eef2f7_100%)] text-slate-900 md:pl-72">
      {/* Fixed sidebar for desktop */}
      <aside className="fixed inset-y-0 left-0 hidden w-72 border-r border-slate-200/80 bg-slate-950 text-white shadow-2xl shadow-slate-300/40 md:block">
        <div className="flex h-full flex-col">
          <div className="px-5 py-6">
            <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-white/[0.06] p-3 shadow-sm">
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-emerald-400 text-base font-black text-slate-950 shadow-lg shadow-emerald-950/30">
              ¥
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-emerald-200">Finance Tracker</p>
                <p className="text-base font-semibold text-white">ワークスペース</p>
              </div>
            </div>
          </div>
          <nav className="flex-1 space-y-1 px-3">
            {items.map((item) =>
              item.href ? (
                <Link
                  key={item.label}
                  href={item.href}
                  className={`group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
                    item.active
                      ? "bg-white text-slate-950 shadow-lg shadow-slate-950/20"
                      : "text-slate-300 hover:bg-white/[0.07] hover:text-white"
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[10px] font-black tracking-wide ${
                      item.active
                        ? "bg-emerald-400 text-slate-950"
                        : "bg-white/10 text-slate-300 group-hover:bg-white/15 group-hover:text-white"
                    }`}
                  >
                    {item.icon}
                  </span>
                  {item.label}
                </Link>
              ) : (
                <button
                  key={item.label}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-slate-500"
                  disabled
                  aria-disabled="true"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-md bg-white/5 text-[10px] font-black">
                    {item.icon}
                  </span>
                  {item.label}
                  <span className="ml-auto rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
                    近日公開
                  </span>
                </button>
              ),
            )}
          </nav>
          <div className="px-3 pb-6">
            {user?.name ? (
              <div className="mb-3 rounded-lg border border-white/10 bg-white/[0.06] px-3 py-3">
                <p className="text-xs text-slate-400">Signed in</p>
                <p className="mt-1 truncate text-sm font-semibold text-white">{user.name}</p>
              </div>
            ) : null}
            <button
              onClick={handleLogout}
              disabled={loggingOut}
              className="flex w-full items-center justify-center rounded-lg border border-white/10 bg-white/[0.06] px-3 py-2 text-sm font-semibold text-slate-200 transition hover:bg-white/10 disabled:opacity-60"
            >
              {loggingOut ? "ログアウト中..." : "ログアウト"}
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <div className="md:pl-0">
        <div className="flex w-full flex-col md:hidden">
          <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 px-4 py-3 shadow-sm shadow-slate-200/60 backdrop-blur">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-950 text-sm font-black text-emerald-300">
                  ¥
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Finance Tracker</p>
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
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold shadow-sm shadow-slate-200"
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
              <div className="absolute inset-y-0 left-0 w-72 max-w-[82vw] bg-slate-950 text-white shadow-2xl">
                <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-400 text-sm font-black text-slate-950">
                      ¥
                    </div>
                    <p className="text-sm font-semibold text-white">メニュー</p>
                  </div>
                  <button
                    aria-label="メニューを閉じる"
                    onClick={() => setOpen(false)}
                    className="rounded-lg border border-white/10 bg-white/10 px-2 py-1 text-sm"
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
                        className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
                          item.active
                            ? "bg-white text-slate-950 font-semibold"
                            : "text-slate-300 hover:bg-white/10"
                        }`}
                      >
                        <span className={`flex h-8 w-8 items-center justify-center rounded-md text-[10px] font-black ${item.active ? "bg-emerald-400 text-slate-950" : "bg-white/10"}`}>
                          {item.icon}
                        </span>
                        {item.label}
                      </Link>
                    ) : (
                      <div
                        key={item.label}
                        className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-slate-500"
                      >
                        <span className="flex h-8 w-8 items-center justify-center rounded-md bg-white/5 text-[10px] font-black">
                          {item.icon}
                        </span>
                        {item.label}
                        <span className="ml-auto rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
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
                    className="w-full rounded-lg border border-white/10 bg-white/[0.06] px-3 py-2 text-sm font-semibold text-slate-200 transition hover:bg-white/10 disabled:opacity-60"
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
          <div className="sticky top-0 z-10 hidden items-center justify-end border-b border-slate-200/80 bg-white/70 px-8 py-3 shadow-sm shadow-slate-200/50 backdrop-blur md:flex">
            {user?.name ? (
              <div className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm shadow-slate-200/70">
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
