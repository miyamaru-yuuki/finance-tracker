import * as React from "react";

type BadgeProps = React.HTMLAttributes<HTMLSpanElement> & {
  variant?: "default" | "outline";
};

export const Badge = ({ className = "", variant = "default", ...props }: BadgeProps) => {
  const styles =
    variant === "outline"
      ? "border border-slate-300 text-slate-700 bg-white"
      : "bg-slate-900 text-white";
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${styles} ${className}`}
      {...props}
    />
  );
};
