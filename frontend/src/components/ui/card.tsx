import * as React from "react";

type CardProps = React.HTMLAttributes<HTMLDivElement>;

export function Card({ className = "", ...props }: CardProps) {
  return (
    <div
      className={`overflow-hidden rounded-lg border border-slate-200/80 bg-white shadow-sm shadow-slate-200/60 ring-1 ring-white/70 ${className}`}
      {...props}
    />
  );
}

export function CardHeader({ className = "", ...props }: CardProps) {
  return <div className={`border-b border-slate-100 bg-slate-50/70 px-6 py-4 ${className}`} {...props} />;
}

export function CardTitle({ className = "", ...props }: CardProps) {
  return <h3 className={`text-base font-semibold leading-tight text-slate-950 ${className}`} {...props} />;
}

export function CardDescription({ className = "", ...props }: CardProps) {
  return <p className={`mt-1 text-sm leading-5 text-slate-500 ${className}`} {...props} />;
}

export function CardContent({ className = "", ...props }: CardProps) {
  return <div className={`px-6 py-5 ${className}`} {...props} />;
}
