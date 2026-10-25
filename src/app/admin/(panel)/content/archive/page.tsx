import type { Metadata } from "next";
import { Suspense } from "react";
import { RestoreButton } from "@/components/admin/controls";
import { Crumbs } from "@/components/admin/crumbs";
import { EmptyState } from "@/components/ui/empty";
import { PageHeader } from "@/components/ui/panel";
import { PageSkeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/format";
import { requireStaff } from "@/server/auth/session";
import { archivedItems } from "@/server/services/content-admin";

export const metadata: Metadata = { title: "الأرشيف" };

const GROUPS = [
  ["stages", "stage", "مراحل"],
  ["series", "series", "سلاسل"],
  ["lessons", "lesson", "دروس"],
  ["books", "book", "كتب"],
  ["tests", "test", "اختبارات"],
] as const;

export default function ArchivePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Archive />
    </Suspense>
  );
}

async function Archive() {
  await requireStaff("content.manage");
  const items = await archivedItems();
  const total = GROUPS.reduce((n, [k]) => n + items[k].length, 0);
  return (
    <div className="max-w-3xl">
      <Crumbs items={[{ href: "/admin/content", label: "المحتوى" }, { label: "الأرشيف" }]} />
      <PageHeader title="الأرشيف" description="العناصر المؤرشفة مخفية عن الجميع، وتقدم الطلاب فيها محفوظ. الاستعادة تعيدها كمسودة." />
      {total === 0 ? (
        <EmptyState title="الأرشيف فارغ" />
      ) : (
        <div className="space-y-8">
          {GROUPS.map(([key, kind, label]) =>
            items[key].length ? (
              <section key={key}>
                <h2 className="mb-2 font-bold text-ink">{label}</h2>
                <ul className="divide-y divide-line rounded-[var(--radius-lg)] border border-line bg-surface">
                  {items[key].map((it) => (
                    <li key={it.id} className="flex items-center gap-3 px-5 py-3">
                      <span className="flex-1 text-ink">{it.title}</span>
                      <span className="text-sm text-ink-faint">{formatDate(it.archivedAt)}</span>
                      <RestoreButton kind={kind} id={it.id} />
                    </li>
                  ))}
                </ul>
              </section>
            ) : null,
          )}
        </div>
      )}
    </div>
  );
}
