import * as React from "react";

type BadgeProps = React.HTMLAttributes<HTMLSpanElement> & {
  variant?: "default" | "outline";
};

export const Badge = ({ className = "", variant = "default", ...props }: BadgeProps) => {
  const styles =
    variant === "outline"
      ? "border border-slate-300 bg-white text-slate-700"
      : "border border-emerald-200 bg-emerald-50 text-emerald-700";
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold shadow-sm ${styles} ${className}`}
      {...props}
    />
  );
};
