import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BookForm, CreateTestForm, FormDialogButton, LessonForm, SeriesForm } from "@/components/admin/content-forms";
import { ArchiveButton, MoveButtons, PublishToggle, StatusBadge } from "@/components/admin/controls";
import { Crumbs } from "@/components/admin/crumbs";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/panel";
import { PageSkeleton } from "@/components/ui/skeleton";
import { formatDuration } from "@/lib/format";
import { embedFor } from "@/lib/media";
import { requireStaff } from "@/server/auth/session";
import { seriesDetail } from "@/server/services/content-admin";

export const metadata: Metadata = { title: "السلسلة" };

export default function SeriesPage({ params }: PageProps<"/admin/content/series/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Series params={params} />
    </Suspense>
  );
}

function SectionHead({ title, action }: { title: string; action: React.ReactNode }) {
  return (
    <div className="mb-3 mt-10 flex items-center justify-between first:mt-0">
      <h2 className="text-lg font-bold text-ink">{title}</h2>
      {action}
    </div>
  );
}

async function Series({ params }: Pick<PageProps<"/admin/content/series/[id]">, "params">) {
  await requireStaff("content.manage");
  const seriesId = Number((await params).id);
  const d = Number.isInteger(seriesId) ? await seriesDetail(seriesId) : null;
  if (!d || d.series.archivedAt) notFound();
  const se = d.series;

  return (
    <div className="max-w-5xl">
      <Crumbs
        items={[
          { href: "/admin/content", label: "المحتوى" },
          { href: `/admin/content/stages/${d.stageId}`, label: `مرحلة ${d.stageTitle}` },
          { label: d.subjectTitle },
        ]}
      />
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            {se.title} <StatusBadge status={se.status} />
          </span>
        }
        description={se.status === "draft" ? "السلسلة مسودة: لن يراها الطلاب حتى تنشرها، حتى لو كانت دروسها منشورة." : undefined}
        actions={
          <>
            <FormDialogButton label="تعديل" title="تعديل السلسلة" variant="secondary">
              <SeriesForm series={se} />
            </FormDialogButton>
            <PublishToggle kind="series" id={se.id} status={se.status} />
            <ArchiveButton kind="series" id={se.id} title={se.title} redirectTo={`/admin/content/stages/${d.stageId}`} />
          </>
        }
      />

      <SectionHead
        title={`الدروس (${d.lessons.length})`}
        action={
          <FormDialogButton label="درس جديد" title="درس جديد" size="sm">
            <LessonForm seriesId={se.id} />
          </FormDialogButton>
        }
      />
      <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-line bg-surface">
        <table className="data-table">
          <thead>
            <tr>
              <th className="w-20">الترتيب</th>
              <th className="w-10">#</th>
              <th>الدرس</th>
              <th>التسجيل</th>
              <th>المدة</th>
              <th>اختبارات</th>
              <th>الحالة</th>
            </tr>
          </thead>
          <tbody>
            {d.lessons.map((l, i) => {
              const media = embedFor(l.videoUrl);
              return (
                <tr key={l.id}>
                  <td>
                    <MoveButtons kind="lesson" id={l.id} first={i === 0} last={i === d.lessons.length - 1} />
                  </td>
                  <td className="tabular-nums text-ink-faint">{i + 1}</td>
                  <td>
                    <Link href={`/admin/content/lessons/${l.id}`} className="font-medium text-brand-600 hover:underline">
                      {l.title}
                    </Link>
                  </td>
                  <td>
                    {!l.videoUrl ? (
                      <Badge tone="warning">لا يوجد</Badge>
                    ) : media ? (
                      <Badge tone="brand">{media.kind === "youtube" ? "يوتيوب" : "داخلي"}</Badge>
                    ) : (
                      <Badge>رابط خارجي</Badge>
                    )}
                  </td>
                  <td className="text-ink-soft">{formatDuration(l.durationSeconds) || "—"}</td>
                  <td className="tabular-nums">{l.tests || "—"}</td>
                  <td>
                    <StatusBadge status={l.status} />
                  </td>
                </tr>
              );
            })}
            {d.lessons.length === 0 && (
              <tr>
                <td colSpan={7} className="py-6 text-center text-ink-faint">
                  لا توجد دروس بعد.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <SectionHead
        title={`الكتب المقررة (${d.books.length})`}
        action={
          <FormDialogButton label="كتاب جديد" title="كتاب جديد" size="sm" variant="secondary">
            <BookForm seriesId={se.id} />
          </FormDialogButton>
        }
      />
      <ul className="divide-y divide-line rounded-[var(--radius-lg)] border border-line bg-surface">
        {d.books.map((b, i) => (
          <li key={b.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <MoveButtons kind="book" id={b.id} first={i === 0} last={i === d.books.length - 1} />
            <div className="min-w-0 flex-1">
              <p className="font-medium text-ink">{b.title}</p>
              <p className="text-xs text-ink-faint">
                {b.totalPages} صفحة{b.author ? ` — ${b.author}` : ""}
                {!b.fileUrl && " — بلا ملف"}
              </p>
            </div>
            <StatusBadge status={b.status} />
            <PublishToggle kind="book" id={b.id} status={b.status} />
            <FormDialogButton label="تعديل" title="تعديل الكتاب" size="sm" variant="ghost">
              <BookForm book={b} />
            </FormDialogButton>
            <ArchiveButton kind="book" id={b.id} title={b.title} />
          </li>
        ))}
        {d.books.length === 0 && <li className="px-5 py-4 text-sm text-ink-faint">لا توجد كتب مقررة لهذه السلسلة.</li>}
      </ul>

      <SectionHead
        title={`اختبارات السلسلة (${d.tests.length})`}
        action={
          <FormDialogButton label="اختبار جديد" title="اختبار على السلسلة كاملة" size="sm" variant="secondary">
            <CreateTestForm seriesId={se.id} defaultTitle={`الاختبار الختامي — ${se.title}`} />
          </FormDialogButton>
        }
      />
      <ul className="divide-y divide-line rounded-[var(--radius-lg)] border border-line bg-surface">
        {d.tests.map((t) => (
          <li key={t.id} className="flex items-center gap-3 px-5 py-3">
            <Link href={`/admin/content/tests/${t.id}`} className="flex-1 font-medium text-brand-600 hover:underline">
              {t.title}
            </Link>
            <span className="text-sm text-ink-faint">
              {t.questions} سؤال — النجاح {t.passPercent}%
            </span>
            <StatusBadge status={t.status} />
          </li>
        ))}
        {d.tests.length === 0 && <li className="px-5 py-4 text-sm text-ink-faint">لا يوجد اختبار على السلسلة كاملة. أسئلة الدروس تُضاف من صفحة كل درس.</li>}
      </ul>
    </div>
  );
}
