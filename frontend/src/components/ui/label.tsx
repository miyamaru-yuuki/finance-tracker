import * as React from "react";

export type LabelProps = React.LabelHTMLAttributes<HTMLLabelElement>;

export const Label = React.forwardRef<HTMLLabelElement, LabelProps>(
  ({ className = "", ...props }, ref) => (
    <label
      ref={ref}
      className={`flex flex-col gap-1 text-sm font-medium text-slate-800 ${className}`}
      {...props}
    />
  ),
);
Label.displayName = "Label";
