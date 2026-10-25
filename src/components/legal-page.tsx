import type { ReactNode } from "react";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <h1 className="font-display text-4xl font-bold text-brand">{title}</h1>
      <p className="mt-2 text-sm text-ink-faint">آخر تحديث: {updated}</p>
      <div className="mt-10 space-y-8 text-[0.9875rem] leading-8 text-ink [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-brand [&_li]:ms-5 [&_li]:list-disc [&_ul]:space-y-1">
        {children}
      </div>
    </main>
  );
}
