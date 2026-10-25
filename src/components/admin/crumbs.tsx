import Link from "next/link";
import { Fragment } from "react";

export function Crumbs({ items }: { items: { href?: string; label: string }[] }) {
  return (
    <nav aria-label="المسار" className="mb-3 flex flex-wrap items-center gap-1.5 text-sm text-ink-faint">
      {items.map((it, i) => (
        <Fragment key={i}>
          {i > 0 && <span aria-hidden="true">‹</span>}
          {it.href ? (
            <Link href={it.href as "/"} className="hover:text-brand-600 hover:underline">
              {it.label}
            </Link>
          ) : (
            <span className="text-ink-soft">{it.label}</span>
          )}
        </Fragment>
      ))}
    </nav>
  );
}
