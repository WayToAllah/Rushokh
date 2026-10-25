import type { ReactNode } from "react";

export function AuthHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-7">
      <h1 className="font-display text-[2rem] font-bold leading-tight text-brand">{title}</h1>
      {children && <p className="mt-2 text-[0.9375rem] leading-7 text-ink-soft">{children}</p>}
    </div>
  );
}
