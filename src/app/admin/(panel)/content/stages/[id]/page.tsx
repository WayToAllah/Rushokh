import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { UnlinkSubjectButton } from "@/components/admin/unlink-subject";
import { FormDialogButton, LinkSubjectForm, SeriesForm, StageForm } from "@/components/admin/content-forms";
import { ArchiveButton, MoveButtons, PublishToggle, StatusBadge } from "@/components/admin/controls";
import { Crumbs } from "@/components/admin/crumbs";
import { EmptyState } from "@/components/ui/empty";
import { PageHeader } from "@/components/ui/panel";
import { PageSkeleton } from "@/components/ui/skeleton";
import { requireStaff } from "@/server/auth/session";
import { activityCount, stageDetail } from "@/server/services/content-admin";

export const metadata: Metadata = { title: "المرحلة" };

export default function StagePage({ params }: PageProps<"/admin/content/stages/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Stage params={params} />
    </Suspense>
  );
}

async function Stage({ params }: Pick<PageProps<"/admin/content/stages/[id]">, "params">) {
  await requireStaff("content.manage");
  const stageId = Number((await params).id);
  const d = Number.isInteger(stageId) ? await stageDetail(stageId) : null;
  if (!d || d.stage.archivedAt) notFound();
  const linked = new Set(d.links.map((l) => l.subjectId));
  const impact = await activityCount("stage", stageId);

  return (
    <div className="max-w-5xl">
      <Crumbs items={[{ href: "/admin/content", label: "المحتوى" }, { label: `مرحلة ${d.stage.title}` }]} />
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            مرحلة {d.stage.title} <StatusBadge status={d.stage.status} />
          </span>
        }
        description={d.stage.description ?? undefined}
        actions={
          <>
            <FormDialogButton label="تعديل" title="تعديل المرحلة" variant="secondary">
              <StageForm stage={d.stage} />
            </FormDialogButton>
            <PublishToggle kind="stage" id={d.stage.id} status={d.stage.status} />
            <ArchiveButton kind="stage" id={d.stage.id} title={d.stage.title} impact={impact} redirectTo="/admin/content" />
          </>
        }
      />

      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-bold text-ink">أقسام المرحلة وسلاسلها</h2>
        <FormDialogButton label="إضافة قسم" title="إضافة قسم للمرحلة" variant="secondary" size="sm">
          <LinkSubjectForm stageId={d.stage.id} subjects={d.allSubjects.filter((s) => !linked.has(s.id))} />
        </FormDialogButton>
      </div>

      {d.links.length === 0 ? (
        <EmptyState title="لا توجد أقسام في هذه المرحلة">أضف قسمًا (مثل العقيدة أو الفقه)، ثم أنشئ فيه سلسلة دروس.</EmptyState>
      ) : (
        <div className="space-y-4">
          {d.links.map((l, i) => (
            <section key={l.linkId} className="rounded-[var(--radius-lg)] border border-line bg-surface">
              <header className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
                <MoveButtons kind="link" id={l.linkId} first={i === 0} last={i === d.links.length - 1} />
                <h3 className="flex-1 font-semibold text-ink">{l.title}</h3>
                <FormDialogButton label="سلسلة جديدة" title={`سلسلة جديدة في ${l.title}`} size="sm" variant="ghost">
                  <SeriesForm stageSubjectId={l.linkId} />
                </FormDialogButton>
                {l.series.length === 0 && <UnlinkSubjectButton linkId={l.linkId} title={l.title} />}
              </header>
              {l.series.length === 0 ? (
                <p className="px-5 py-4 text-sm text-ink-faint">لا توجد سلاسل في هذا القسم بعد.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {l.series.map((se, j) => (
                    <li key={se.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                      <MoveButtons kind="series" id={se.id} first={j === 0} last={j === l.series.length - 1} />
                      <Link href={`/admin/content/series/${se.id}`} className="flex-1 font-medium text-brand-600 hover:underline">
                        {se.title}
                      </Link>
                      <span className="text-sm text-ink-faint">
                        {se.lessons} درس{se.drafts ? ` (${se.drafts} مسودة)` : ""}
                      </span>
                      <StatusBadge status={se.status} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
