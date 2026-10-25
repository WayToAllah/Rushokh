import Link from "next/link";
import { cn } from "@/lib/cn";

/** The seal: a circle with the letter "ra" in the middle, borrowed from the old site's seal */
export function Seal({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn("h-9 w-9", className)} aria-hidden="true">
      <circle cx="20" cy="20" r="18.5" fill="none" stroke="var(--color-gold)" strokeWidth="1.5" />
      <circle cx="20" cy="20" r="15" fill="none" stroke="var(--color-gold)" strokeWidth="0.6" strokeDasharray="1.5 2.2" />
      <text x="20" y="26.5" textAnchor="middle" fontFamily="Amiri, serif" fontSize="19" fontWeight="700" fill="var(--color-brand)">
        ر
      </text>
    </svg>
  );
}

export function Brand({ href = "/", className, subtitle = true }: { href?: string; className?: string; subtitle?: boolean }) {
  return (
    <Link href={href as "/"} className={cn("flex items-center gap-2.5", className)}>
      <Seal />
      <span className="flex flex-col">
        <span className="font-display text-[1.45rem] font-bold leading-[1.1] text-brand">رسوخ</span>
        {subtitle && <span className="text-[0.7rem] leading-4 text-ink-faint">أكاديمية العلم الشرعي</span>}
      </span>
    </Link>
  );
}
