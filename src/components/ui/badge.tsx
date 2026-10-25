import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

const tones = {
  neutral: "bg-sunken text-ink-soft",
  brand: "bg-brand-100 text-brand-600",
  success: "bg-success-100 text-success",
  warning: "bg-warning-100 text-warning",
  danger: "bg-danger-100 text-danger",
  gold: "bg-gold-100 text-[#7a5a22]",
} as const;

export function Badge({ tone = "neutral", children, className }: { tone?: keyof typeof tones; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap", tones[tone], className)}>
      {children}
    </span>
  );
}
