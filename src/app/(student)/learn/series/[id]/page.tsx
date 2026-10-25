import type { Metadata } from "next";
import { BookOpen, CircleCheck, Circle, CircleDot, ListVideo } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BookPageForm } from "@/components/student/book-progress";
import { TestRow } from "@/components/student/test-row";
import { ButtonLink } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/progress";
import { PageSkeleton } from "@/components/ui/skeleton";
import { formatDuration } from "@/lib/format";
import { toSafeUrl } from "@/lib/media";
import { requireStudent } from "@/server/auth/session";
import { seriesPage } from "@/server/services/student-views";

export const metadata: Metadata = { title: "السلسلة" };

export default function SeriesRoute({ params }: PageProps<"/learn/series/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Series params={params} />
    </Suspense>
  );
}

async function Series({ params }: Pick<PageProps<"/learn/series/[id]">, "params">) {
  const seriesId = Number((await params).id);
  if (!Number.isInteger(seriesId)) notFound();
  const v = await requireStudent(`/learn/series/${seriesId}`);
  const d = await seriesPage(v.id, seriesId);
  if (!d) notFound();
  const playlist = toSafeUrl(d.series.playlistUrl);

  return (
    <div className="mx-auto max-w-4xl">
      <nav aria-label="مكان السلسلة" className="mb-4 flex items-center gap-1.5 text-sm text-ink-faint">
        <Link href={`/learn/curriculum#stage-${d.stage.id}`} className="hover:text-brand-600 hover:underline">
          مرحلة {d.stage.title}
        </Link>
        <span aria-hidden="true">‹</span>
        <span>{d.subject.title}</span>
      </nav>
      <header className="mb-6">
        <h1 className="font-display text-[2rem] font-bold text-brand">{d.series.title}</h1>
        {d.series.description && <p className="mt-1 max-w-2xl text-ink-soft">{d.series.description}</p>}
        <div className="mt-4 flex max-w-md items-center gap-3">
          <ProgressBar value={d.tally.percent} tone={d.tally.complete ? "gold" : "brand"} label="إنجاز السلسلة" />
          <span className="shrink-0 text-sm font-semibold text-ink-soft">{d.tally.percent}%</span>
        </div>
        {playlist && (
          <ButtonLink href={playlist.toString() as "/"} target="_blank" rel="noopener noreferrer" variant="ghost" size="sm" className="mt-3 -ms-3">
            <ListVideo className="h-4 w-4" /> قائمة التشغيل كاملة
          </ButtonLink>
        )}
      </header>

      <section aria-labelledby="lessons-h">
        <h2 id="lessons-h" className="mb-3 text-lg font-bold text-ink">
          الدروس
        </h2>
        <ol className="divide-y divide-line overflow-hidden rounded-[var(--radius-lg)] border border-line bg-surface">
          {d.lessons.map((l) => (
            <li key={l.id}>
              <Link href={`/learn/lessons/${l.id}`} className="flex items-center gap-4 px-5 py-3.5 hover:bg-brand-50/60">
                <span className="w-6 text-center text-sm font-semibold text-ink-faint">{l.number}</span>
                {l.done ? (
                  <CircleCheck className="h-5 w-5 shrink-0 text-success" aria-label="مكتمل" />
                ) : l.listened ? (
                  <CircleDot className="h-5 w-5 shrink-0 text-warning" aria-label="مسموع وبقيت أسئلته" />
                ) : (
                  <Circle className="h-5 w-5 shrink-0 text-line-strong" aria-label="لم يُكتمل" />
                )}
                <span className="min-w-0 flex-1 truncate font-medium text-ink">{l.title}</span>
                {l.listened && !l.done && <span className="hidden text-xs text-warning sm:inline">بقيت الأسئلة</span>}
                {l.durationSeconds ? <span className="shrink-0 text-xs text-ink-faint">{formatDuration(l.durationSeconds)}</span> : null}
              </Link>
            </li>
          ))}
          {d.lessons.length === 0 && <li className="px-5 py-4 text-sm text-ink-faint">لم تُضف دروس بعد.</li>}
        </ol>
      </section>

      {d.books.length > 0 && (
        <section aria-labelledby="books-h" className="mt-10">
          <h2 id="books-h" className="mb-3 text-lg font-bold text-ink">
            الكتب المقررة
          </h2>
          <ul className="space-y-3">
            {d.books.map((b) => {
              const href = toSafeUrl(b.fileUrl);
              return (
                <li key={b.id} className="rounded-[var(--radius-lg)] border border-line bg-surface p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <BookOpen className={b.done ? "h-5 w-5 text-success" : "h-5 w-5 text-brand-500"} />
                      <div>
                        <p className="font-medium text-ink">{b.title}</p>
                        {b.author && <p className="text-xs text-ink-faint">{b.author}</p>}
                      </div>
                    </div>
                    {href && (
                      <ButtonLink href={href.toString() as "/"} target="_blank" rel="noopener noreferrer" variant="secondary" size="sm">
                        فتح الكتاب
                      </ButtonLink>
                    )}
                  </div>
                  <ProgressBar value={b.totalPages ? (b.currentPage / b.totalPages) * 100 : 100} className="mt-4" label={`التقدم في ${b.title}`} />
                  <div className="mt-3">
                    <BookPageForm bookId={b.id} current={b.currentPage} total={b.totalPages} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {d.tests.length > 0 && (
        <section aria-labelledby="tests-h" className="mt-10">
          <h2 id="tests-h" className="mb-3 text-lg font-bold text-ink">
            اختبارات السلسلة
          </h2>
          <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-lg)] border border-line bg-surface">
            {d.tests.map((t) => (
              <TestRow key={t.id} test={t} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
