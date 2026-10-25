import type { Metadata } from "next";
import { Suspense } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { EmptyState } from "@/components/ui/empty";
import { PageHeader } from "@/components/ui/panel";
import { PageSkeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/format";
import { requireStaff } from "@/server/auth/session";
import { auditEntries } from "@/server/services/audit-read";

export const metadata: Metadata = { title: "سجل النشاط" };

export default function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Log searchParams={searchParams} />
    </Suspense>
  );
}

async function Log({ searchParams }: { searchParams: PageProps<"/admin/audit">["searchParams"] }) {
  await requireStaff("audit.view");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : undefined;
  const before = Number(sp.before) || undefined;
  const { rows, nextBefore } = await auditEntries({ q, before });
  return (
    <div className="max-w-5xl">
      <PageHeader title="سجل النشاط" description="كل إجراء إداري مسجّل: من فعله، ومتى، وعلى ماذا. لا يمكن تعديل السجل أو حذفه من اللوحة." />
      <form className="mb-5 flex gap-2" role="search">
        <Input name="q" defaultValue={q} placeholder="بحث في السجل" aria-label="بحث في السجل" className="max-w-sm" />
        <Button type="submit" variant="secondary">
          بحث
        </Button>
      </form>
      {rows.length === 0 ? (
        <EmptyState title="لا توجد إدخالات" />
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-line bg-surface">
          <table className="data-table">
            <thead>
              <tr>
                <th>الوقت</th>
                <th>العضو</th>
                <th>الإجراء</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap text-ink-soft">{formatDateTime(r.createdAt)}</td>
                  <td className="whitespace-nowrap">{r.actorName ?? "—"}</td>
                  <td>{r.summary ?? r.action}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {nextBefore && (
        <div className="mt-4">
          <ButtonLink href={`/admin/audit?${new URLSearchParams({ ...(q ? { q } : {}), before: String(nextBefore) })}`} variant="secondary" size="sm">
            الأقدم
          </ButtonLink>
        </div>
      )}
    </div>
  );
}
