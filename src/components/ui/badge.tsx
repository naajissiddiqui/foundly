import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-sm border px-2 py-0.5 text-[11px] font-medium tracking-tight transition-colors",
  {
    variants: {
      variant: {
        default: "border-neutral-200 bg-neutral-50 text-neutral-700",
        solid: "border-neutral-900 bg-neutral-900 text-white",
        outline: "border-neutral-200 bg-white text-neutral-600",
        success: "border-emerald-200/80 bg-emerald-50/70 text-emerald-800",
        warning: "border-amber-200/80 bg-amber-50/70 text-amber-800",
        info: "border-slate-200 bg-slate-50 text-slate-700",
        danger: "border-red-200/80 bg-red-50/70 text-red-700",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

