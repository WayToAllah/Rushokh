import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CreateTestForm, FormDialogButton, LessonForm } from "@/components/admin/content-forms";
import { ArchiveButton, PublishToggle, StatusBadge } from "@/components/admin/controls";
import { Crumbs } from "@/components/admin/crumbs";
import { FormAlert } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/panel";
import { PageSkeleton } from "@/components/ui/skeleton";
import { requireStaff } from "@/server/auth/session";
import { lessonDetail } from "@/server/services/content-admin";

export const metadata: Metadata = { title: "الدرس" };

export default function LessonAdminPage({ params, searchParams }: PageProps<"/admin/content/lessons/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Lesson params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Lesson({ params, searchParams }: Pick<PageProps<"/admin/content/lessons/[id]">, "params" | "searchParams">) {
  await requireStaff("content.manage");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const d = Number.isInteger(Number(id)) ? await lessonDetail(Number(id)) : null;
  if (!d || d.lesson.archivedAt) notFound();
  const l = d.lesson;
  return (
    <div className="max-w-3xl">
      <Crumbs
        items={[{ href: "/admin/content", label: "المحتوى" }, { href: `/admin/content/series/${l.seriesId}`, label: d.seriesTitle }, { label: l.title }]}
      />
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            {l.title} <StatusBadge status={l.status} />
          </span>
        }
        description={`سمعه ${d.stats.listened} طالب، وفتحه ${d.stats.opened}.`}
        actions={
          <>
            <PublishToggle kind="lesson" id={l.id} status={l.status} />
            <ArchiveButton kind="lesson" id={l.id} title={l.title} impact={d.stats.opened} redirectTo={`/admin/content/series/${l.seriesId}`} />
          </>
        }
      />
      {sp.created && (
        <div className="mb-6">
          <FormAlert tone="success">أُنشئ الدرس كمسودة. أكمل بياناته ثم اضغط «نشر» ليظهر للطلاب.</FormAlert>
        </div>
      )}
      <section className="rounded-[var(--radius-lg)] border border-line bg-surface p-6">
        <LessonForm lesson={l} />
      </section>

      <section className="mt-10">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-ink">أسئلة الدرس</h2>
          <FormDialogButton label="اختبار على الدرس" title="أسئلة على هذا الدرس" size="sm" variant="secondary">
            <CreateTestForm seriesId={l.seriesId} lessonId={l.id} defaultTitle={`أسئلة ${l.title}`} />
          </FormDialogButton>
        </div>
        <p className="mb-3 text-sm text-ink-soft">لا يُحتسب الدرس مكتملًا للطالب حتى ينجح في أسئلته المنشورة.</p>
        <ul className="divide-y divide-line rounded-[var(--radius-lg)] border border-line bg-surface">
          {d.tests.map((t) => (
            <li key={t.id} className="flex items-center gap-3 px-5 py-3">
              <Link href={`/admin/content/tests/${t.id}`} className="flex-1 font-medium text-brand-600 hover:underline">
                {t.title}
              </Link>
              <span className="text-sm text-ink-faint">{t.questions} سؤال</span>
              <StatusBadge status={t.status} />
            </li>
          ))}
          {d.tests.length === 0 && <li className="px-5 py-4 text-sm text-ink-faint">لا توجد أسئلة على هذا الدرس.</li>}
        </ul>
      </section>
    </div>
  );
}
