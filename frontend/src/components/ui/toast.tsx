"use client";

import * as React from "react";
import { createPortal } from "react-dom";

export type Toast = {
  id: number;
  title?: string;
  description?: string;
  variant?: "default" | "destructive" | "success";
};

type ToastContextValue = {
  addToast: (toast: Omit<Toast, "id">) => void;
};

const ToastContext = React.createContext<ToastContextValue | undefined>(undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<Toast[]>([]);
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const addToast = React.useCallback((toast: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, ...toast }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  return (
    <ToastContext.Provider value={{ addToast }}>
      {children}
      {mounted &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed right-4 top-4 z-50 flex w-full max-w-sm flex-col gap-3">
            {toasts.map((toast) => (
              <div
                key={toast.id}
                className={`rounded-lg border px-4 py-3 shadow-lg backdrop-blur-sm transition ${
                  toast.variant === "destructive"
                    ? "border-red-200 bg-white text-red-700"
                    : toast.variant === "success"
                      ? "border-emerald-200 bg-white text-emerald-700"
                      : "border-slate-200 bg-white text-slate-900"
                }`}
              >
                {toast.title && <p className="text-sm font-semibold">{toast.title}</p>}
                {toast.description && (
                  <p className="text-sm text-slate-600">{toast.description}</p>
                )}
              </div>
            ))}
          </div>,
          document.body,
        )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = React.useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}
