import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

const base =
  "inline-flex items-center justify-center gap-2 font-semibold whitespace-nowrap transition-colors select-none disabled:pointer-events-none disabled:opacity-55 rounded-[var(--radius-md)]";

const variants = {
  primary: "bg-brand text-white hover:bg-brand-600 active:bg-brand",
  secondary: "bg-surface text-brand border border-line-strong hover:bg-brand-50",
  ghost: "text-brand-600 hover:bg-brand-50",
  danger: "bg-danger text-white hover:bg-[#8c3725]",
  "danger-ghost": "text-danger hover:bg-danger-100",
  gold: "bg-gold text-white hover:bg-[#93702f]",
} as const;

const sizes = {
  sm: "h-8 px-3 text-[0.8125rem]",
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-6 text-[0.9375rem]",
  icon: "h-9 w-9",
} as const;

export type ButtonStyle = { variant?: keyof typeof variants; size?: keyof typeof sizes };

export function buttonClass({ variant = "primary", size = "md" }: ButtonStyle = {}, className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

export function Button({ variant, size, className, type = "button", ...props }: ComponentProps<"button"> & ButtonStyle) {
  return <button type={type} className={buttonClass({ variant, size }, className)} {...props} />;
}

/** A link styled as a button. href is internal or external text (typed links are checked in direct Link usage) */
export function ButtonLink({ variant, size, className, href, ...props }: Omit<ComponentProps<typeof Link>, "href"> & ButtonStyle & { href: string }) {
  return <Link className={buttonClass({ variant, size }, className)} href={href as "/"} {...props} />;
}
