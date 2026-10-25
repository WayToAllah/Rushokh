import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { FormAlert } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/panel";
import { PageSkeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/format";
import { firstName } from "@/lib/names";
import { can } from "@/server/auth/permissions";
import { requireStaff } from "@/server/auth/session";
import { overviewStats } from "@/server/services/admin-stats";
import { discussionsInbox } from "@/server/services/comments";
import { pendingReviewCount } from "@/server/services/grading";

export const metadata: Metadata = { title: "لوحة الإدارة" };

export default function AdminHome({ searchParams }: PageProps<"/admin">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Overview searchParams={searchParams} />
    </Suspense>
  );
}

async function Overview({ searchParams }: { searchParams: PageProps<"/admin">["searchParams"] }) {
  const sp = await searchParams;
  const v = await requireStaff();
  const [stats, pending, inbox] = await Promise.all([overviewStats(), pendingReviewCount(), discussionsInbox({ onlyUnanswered: true, limit: 1 })]);
  const maxStage = Math.max(1, ...stats.byStage.map((x) => x.n));

  return (
    <div className="max-w-6xl">
      <PageHeader title={`أهلًا ${firstName(v.name)}`} description="ملخص حال الأكاديمية اليوم." />
      {sp.denied && (
        <div className="mb-6">
          <FormAlert>ليست لديك صلاحية لفتح الصفحة المطلوبة.</FormAlert>
        </div>
      )}

      {(pending > 0 || inbox.unansweredCount > 0) && (
        <div className="mb-8 grid gap-3 sm:grid-cols-2">
          {pending > 0 && can(v.role, "grading.review") && (
            <Link
              href="/admin/grading"
              className="flex items-center justify-between rounded-[var(--radius-lg)] border border-warning/30 bg-warning-100 px-5 py-4 text-warning hover:border-warning"
            >
              <span className="font-semibold">{pending === 1 ? "محاولة واحدة تنتظر التصحيح" : `${pending} محاولات تنتظر التصحيح`}</span>
              <span className="text-sm">ابدأ التصحيح</span>
            </Link>
          )}
          {inbox.unansweredCount > 0 && can(v.role, "discussions.moderate") && (
            <Link
              href="/admin/discussions"
              className="flex items-center justify-between rounded-[var(--radius-lg)] border border-brand-100 bg-brand-50 px-5 py-4 text-brand-600 hover:border-brand-500"
            >
              <span className="font-semibold">{inbox.unansweredCount === 1 ? "سؤال واحد بلا رد" : `${inbox.unansweredCount} أسئلة بلا رد`}</span>
              <span className="text-sm">الرد على الطلاب</span>
            </Link>
          )}
        </div>
      )}

      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label="الطلاب" value={stats.totals.total} note={`${stats.totals.newMonth} جديد خلال 30 يومًا`} />
        <Kpi
          label="نشطون هذا الأسبوع"
          value={stats.active7}
          note={stats.totals.total ? `${Math.round((stats.active7 / stats.totals.total) * 100)}% من الطلاب` : ""}
        />
        <Kpi label="شهادات صادرة" value={stats.certificates.total} note={`${stats.certificates.month} خلال 30 يومًا`} />
        <Kpi
          label="بريد غير مؤكد"
          value={stats.totals.unverified}
          note={stats.totals.suspended ? `${stats.totals.suspended} حساب موقوف` : "لا حسابات موقوفة"}
        />
      </dl>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="rounded-[var(--radius-lg)] border border-line bg-surface p-6">
          <h2 className="font-bold text-ink">توزيع الطلاب على المراحل</h2>
          <ul className="mt-5 space-y-3">
            {stats.byStage.map((st) => (
              <li key={st.stageId} className="grid grid-cols-[6.5rem_minmax(0,1fr)_2.5rem] items-center gap-3 text-sm">
                <span className="truncate text-ink-soft">{st.title}</span>
                <span className="h-2.5 overflow-hidden rounded-full bg-sunken">
                  <span className="block h-full rounded-full bg-brand-500" style={{ width: `${(st.n / maxStage) * 100}%` }} />
                </span>
                <span className="text-end font-semibold tabular-nums text-ink">{st.n}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-[var(--radius-lg)] border border-line bg-surface p-6">
          <div className="flex items-baseline justify-between">
            <h2 className="font-bold text-ink">أحدث المسجّلين</h2>
            <Link href="/admin/students" className="text-sm text-brand-600 hover:underline">
              كل الطلاب
            </Link>
          </div>
          <ul className="mt-4 divide-y divide-line">
            {stats.recent.map((u) => (
              <li key={u.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <Link href={`/admin/students/${u.id}`} className="font-medium text-ink hover:text-brand-600">
                  {u.name}
                </Link>
                <span className="flex items-center gap-2 text-ink-faint">
                  {!u.verified && <Badge tone="warning">لم يؤكد البريد</Badge>}
                  {formatDate(u.createdAt)}
                </span>
              </li>
            ))}
            {stats.recent.length === 0 && <li className="py-3 text-sm text-ink-faint">لا يوجد طلاب بعد.</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}

function Kpi({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <div className="rounded-[var(--radius-lg)] border border-line bg-surface px-5 py-4">
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className="mt-1 font-display text-3xl font-bold tabular-nums text-brand">{value.toLocaleString("en-US")}</dd>
      {note && <p className="mt-0.5 text-xs text-ink-faint">{note}</p>}
    </div>
  );
}
