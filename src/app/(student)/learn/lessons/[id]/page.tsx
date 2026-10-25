import type { Metadata } from "next";
import { ArrowLeft, ArrowRight, BookOpen, FileText, Lock } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CommentComposer, CommentThread } from "@/components/student/discussion";
import { MarkListenedButton } from "@/components/student/lesson-actions";
import { LessonPlayer } from "@/components/student/lesson-player";
import { NotesEditor } from "@/components/student/notes-editor";
import { TestRow } from "@/components/student/test-row";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty";
import { PageSkeleton, Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/format";
import { embedFor, toSafeUrl } from "@/lib/media";
import { requireStudent } from "@/server/auth/session";
import { lessonComments } from "@/server/services/comments";
import { getNote, recordLessonOpen } from "@/server/services/learning";
import { lessonPage } from "@/server/services/student-views";

export const metadata: Metadata = { title: "الدرس" };

const TABS = [
  { key: "summary", label: "الملخص" },
  { key: "questions", label: "أسئلة الدرس" },
  { key: "discussion", label: "النقاش" },
  { key: "notes", label: "ملاحظاتي" },
] as const;
type Tab = (typeof TABS)[number]["key"];

export default function LessonRoute({ params, searchParams }: PageProps<"/learn/lessons/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Lesson params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Lesson({ params, searchParams }: Pick<PageProps<"/learn/lessons/[id]">, "params" | "searchParams">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const lessonId = Number(id);
  if (!Number.isInteger(lessonId)) notFound();
  const v = await requireStudent(`/learn/lessons/${lessonId}`);
  const d = await lessonPage(v.id, lessonId);
  if (d.status === "missing") notFound();
  if (d.status === "locked") {
    return (
      <EmptyState title="هذا الدرس لم يُفتح لك بعد" action={<ButtonLink href="/learn">العودة لرحلتي</ButtonLink>}>
        <span className="inline-flex items-center gap-1.5">
          <Lock className="h-4 w-4" /> الدرس في مرحلة {d.stageTitle}، وتُفتح تلقائيًا بعد إتمام المرحلة التي قبلها.
        </span>
      </EmptyState>
    );
  }
  await recordLessonOpen(v.id, lessonId);

  const tab: Tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as Tab) : "summary";
  const media = embedFor(d.lesson.videoUrl);
  const external = !media ? toSafeUrl(d.lesson.videoUrl) : null;
  const counts: Partial<Record<Tab, number>> = { questions: d.tests.length };

  return (
    <article className="mx-auto max-w-4xl">
      <nav aria-label="مكان الدرس" className="mb-4 flex flex-wrap items-center gap-1.5 text-sm text-ink-faint">
        <Link href="/learn/curriculum" className="hover:text-brand-600 hover:underline">
          مرحلة {d.stage.title}
        </Link>
        <span aria-hidden="true">‹</span>
        <span>{d.subject.title}</span>
        <span aria-hidden="true">‹</span>
        <Link href={`/learn/series/${d.series.id}`} className="hover:text-brand-600 hover:underline">
          {d.series.title}
        </Link>
      </nav>

      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-ink-faint">
            الدرس {d.lesson.number} من {d.lesson.count}
            {d.lesson.durationSeconds ? ` — ${formatDuration(d.lesson.durationSeconds)}` : ""}
          </p>
          <h1 className="font-display text-[2rem] font-bold leading-tight text-brand">{d.lesson.title}</h1>
        </div>
        {d.done ? (
          <Badge tone="success" className="px-3 py-1 text-sm">
            مكتمل
          </Badge>
        ) : d.listened && d.tests.length ? (
          <Badge tone="warning" className="px-3 py-1 text-sm">
            {d.tests.some((t) => t.pending) ? "الأسئلة قيد التصحيح" : "بقيت أسئلة الدرس"}
          </Badge>
        ) : null}
      </header>

      {media ? (
        <LessonPlayer media={media} lessonId={lessonId} title={d.lesson.title} resumeAt={d.resumeAt} />
      ) : (
        <div className="flex aspect-[21/9] flex-col items-center justify-center gap-3 rounded-[var(--radius-lg)] border border-dashed border-line-strong bg-surface text-center">
          {external ? (
            <>
              <p className="text-ink-soft">يُعرض هذا الدرس في موقعه الأصلي.</p>
              <ButtonLink href={external.toString() as "/"} target="_blank" rel="noopener noreferrer" variant="secondary">
                فتح الدرس
              </ButtonLink>
            </>
          ) : (
            <p className="text-ink-soft">لم يُرفع تسجيل هذا الدرس بعد.</p>
          )}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <MarkListenedButton lessonId={lessonId} listened={d.listened} hasTests={d.tests.length > 0} />
        <div className="ms-auto flex gap-2">
          {d.prev && (
            <ButtonLink href={`/learn/lessons/${d.prev.id}`} variant="ghost" title={d.prev.title}>
              <ArrowRight className="h-4 w-4" /> السابق
            </ButtonLink>
          )}
          {d.next && (
            <ButtonLink href={`/learn/lessons/${d.next.id}`} variant="secondary" title={d.next.title}>
              التالي <ArrowLeft className="h-4 w-4" />
            </ButtonLink>
          )}
        </div>
      </div>

      <div role="tablist" aria-label="محتوى الدرس" className="mt-8 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map((t) => (
          <Link
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            href={`/learn/lessons/${lessonId}?tab=${t.key}`}
            scroll={false}
            replace
            className={cn(
              "-mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-medium",
              tab === t.key ? "border-brand text-brand" : "border-transparent text-ink-soft hover:text-ink",
            )}
          >
            {t.label}
            {counts[t.key] ? <span className="rounded-full bg-sunken px-1.5 text-xs text-ink-soft">{counts[t.key]}</span> : null}
          </Link>
        ))}
      </div>

      <div role="tabpanel" className="py-6">
        {tab === "summary" && (
          <div className="space-y-6">
            {d.lesson.summary ? <p className="prose-ar text-ink">{d.lesson.summary}</p> : <p className="text-ink-faint">لم يُكتب ملخص لهذا الدرس بعد.</p>}
            {(d.lesson.summaryFileUrl || d.books.length > 0) && (
              <ul className="flex flex-wrap gap-2">
                {d.lesson.summaryFileUrl && toSafeUrl(d.lesson.summaryFileUrl) && (
                  <li>
                    <ButtonLink href={toSafeUrl(d.lesson.summaryFileUrl)!.toString() as "/"} target="_blank" rel="noopener noreferrer" variant="secondary" size="sm">
                      <FileText className="h-4 w-4" /> ملف الملخص
                    </ButtonLink>
                  </li>
                )}
                {d.books.map((b) =>
                  toSafeUrl(b.fileUrl) ? (
                    <li key={b.id}>
                      <ButtonLink href={toSafeUrl(b.fileUrl)!.toString() as "/"} target="_blank" rel="noopener noreferrer" variant="secondary" size="sm">
                        <BookOpen className="h-4 w-4" /> {b.title}
                      </ButtonLink>
                    </li>
                  ) : null,
                )}
              </ul>
            )}
          </div>
        )}
        {tab === "questions" &&
          (d.tests.length ? (
            <div className="space-y-3">
              <p className="text-sm text-ink-soft">يُحتسب الدرس مكتملًا بعد سماعه والنجاح في أسئلته.</p>
              <ul className="divide-y divide-line rounded-[var(--radius-lg)] border border-line bg-surface">
                {d.tests.map((t) => (
                  <TestRow key={t.id} test={t} />
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-ink-faint">لا توجد أسئلة على هذا الدرس.</p>
          ))}
        {tab === "discussion" && (
          <Suspense fallback={<Skeleton className="h-40" />}>
            <Discussion lessonId={lessonId} viewerId={v.id} />
          </Suspense>
        )}
        {tab === "notes" && (
          <Suspense fallback={<Skeleton className="h-60" />}>
            <Notes lessonId={lessonId} userId={v.id} />
          </Suspense>
        )}
      </div>
    </article>
  );
}

async function Discussion({ lessonId, viewerId }: { lessonId: number; viewerId: string }) {
  const items = await lessonComments(lessonId, viewerId);
  return (
    <div>
      <CommentComposer lessonId={lessonId} />
      {items.length ? (
        <ul className="mt-4 divide-y divide-line">
          {items.map((c) => (
            <CommentThread key={c.id} c={c} lessonId={lessonId} canModerate={false} />
          ))}
        </ul>
      ) : (
        <p className="mt-8 text-center text-sm text-ink-faint">لا توجد مشاركات بعد. ابدأ أنت بسؤال أو فائدة.</p>
      )}
    </div>
  );
}

async function Notes({ lessonId, userId }: { lessonId: number; userId: string }) {
  const note = await getNote(userId, lessonId);
  return <NotesEditor lessonId={lessonId} initial={note?.body ?? ""} savedAt={note?.updatedAt ?? null} />;
}
