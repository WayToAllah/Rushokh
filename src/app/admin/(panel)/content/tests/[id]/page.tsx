import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TestSettingsForm } from "@/components/admin/content-forms";
import { ArchiveButton, PublishToggle, StatusBadge } from "@/components/admin/controls";
import { Crumbs } from "@/components/admin/crumbs";
import { QuestionList } from "@/components/admin/question-editor";
import { PageHeader } from "@/components/ui/panel";
import { PageSkeleton } from "@/components/ui/skeleton";
import { requireStaff } from "@/server/auth/session";
import { testForEditing } from "@/server/services/tests-admin";

export const metadata: Metadata = { title: "الاختبار" };

export default function TestAdminPage({ params }: PageProps<"/admin/content/tests/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TestEditor params={params} />
    </Suspense>
  );
}

async function TestEditor({ params }: Pick<PageProps<"/admin/content/tests/[id]">, "params">) {
  await requireStaff("tests.manage");
  const testId = Number((await params).id);
  const d = Number.isInteger(testId) ? await testForEditing(testId) : null;
  if (!d || d.test.archivedAt) notFound();
  const t = d.test;
  const back = t.lessonId
    ? { href: `/admin/content/lessons/${t.lessonId}`, label: d.lessonTitle ?? "الدرس" }
    : { href: `/admin/content/series/${t.seriesId}`, label: d.seriesTitle };
  return (
    <div className="max-w-5xl">
      <Crumbs
        items={[
          { href: "/admin/content", label: "المحتوى" },
          { href: `/admin/content/series/${t.seriesId}`, label: d.seriesTitle },
          ...(t.lessonId ? [back] : []),
          { label: t.title },
        ]}
      />
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            {t.title} <StatusBadge status={t.status} />
          </span>
        }
        description={
          d.stats.attempts
            ? `${d.stats.attempts} محاولة من ${d.stats.students} طالب — متوسط الدرجات ${d.stats.avgScore ?? "—"}% — نسبة النجاح ${d.stats.passRate ?? "—"}%`
            : "لم يؤدّه أحد بعد."
        }
        actions={
          <>
            <PublishToggle kind="test" id={t.id} status={t.status} />
            <ArchiveButton kind="test" id={t.id} title={t.title} impact={d.stats.students} redirectTo={back.href} />
          </>
        }
      />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section>
          <h2 className="mb-3 text-lg font-bold text-ink">الأسئلة ({d.questions.length})</h2>
          <QuestionList testId={t.id} questions={d.questions} hasAttempts={d.stats.attempts > 0} />
        </section>
        <aside>
          <h2 className="mb-3 text-lg font-bold text-ink">الإعدادات</h2>
          <div className="rounded-[var(--radius-lg)] border border-line bg-surface p-5">
            <TestSettingsForm test={t} />
          </div>
        </aside>
      </div>
    </div>
  );
}
