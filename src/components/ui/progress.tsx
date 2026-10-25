import { cn } from "@/lib/cn";

export function ProgressBar({ value, tone = "brand", className, label }: { value: number; tone?: "brand" | "gold"; className?: string; label?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={v}
      aria-label={label}
      className={cn("h-2 w-full overflow-hidden rounded-full bg-sunken", className)}
    >
      <div className={cn("h-full rounded-full transition-[width] duration-500", tone === "gold" ? "bg-gold" : "bg-brand-500")} style={{ width: `${v}%` }} />
    </div>
  );
}

/** A small progress ring (subjects and series) */
export function ProgressRing({ value, size = 44 }: { value: number; size?: number }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  const done = v >= 100;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${v}%`}>
      <svg viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-sunken)" strokeWidth="4" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={done ? "var(--color-gold)" : "var(--color-brand-500)"}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * v) / 100}
        />
      </svg>
      <span className={cn("absolute inset-0 flex items-center justify-center text-[0.7rem] font-semibold", done ? "text-gold" : "text-brand-600")}>
        {done ? "✓" : `${v}%`}
      </span>
    </div>
  );
}
