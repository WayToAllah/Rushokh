import type { Metadata } from "next";
import { ArrowLeft, Award, BookOpen, ClipboardCheck, Clock, PlayCircle } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { SanadChain } from "@/components/student/sanad-chain";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty";
import { ProgressBar, ProgressRing } from "@/components/ui/progress";
import { PageSkeleton } from "@/components/ui/skeleton";
import { firstName } from "@/lib/names";
import { booksWord, lessonsWord, testsWord } from "@/lib/format";
import { requireStudent } from "@/server/auth/session";
import { dashboard } from "@/server/services/student-views";

export const metadata: Metadata = { title: "رحلتي" };

export default function LearnHome() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  const v = await requireStudent("/learn");
  const d = await dashboard(v.id);
  const first = firstName(v.name);

  if (!d.current) {
    return <EmptyState title={`أهلًا بك يا ${first}`}>لم تُنشر مراحل المنهج بعد. سيظهر المحتوى هنا فور إضافته، وسنخبرك بذلك.</EmptyState>;
  }
  const t = d.current.tally;

  return (
    <div className="space-y-10">
      <section>
        <h1 className="font-display text-[2rem] font-bold text-brand">السلام عليكم، {first}</h1>
        <p className="mt-1 text-ink-soft">
          أنت الآن في <strong className="text-ink">مرحلة {d.current.title}</strong>
          {d.certificates > 0 && <> ولديك {d.certificates === 1 ? "شهادة واحدة" : d.certificates === 2 ? "شهادتان" : `${d.certificates} شهادات`}</>}.
        </p>
      </section>

      <SanadChain nodes={d.chain} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        {d.finishedAll ? (
          <section className="flex flex-col justify-between rounded-[var(--radius-lg)] bg-gold p-7 text-white">
            <div>
              <Award className="h-9 w-9" />
              <h2 className="mt-4 font-display text-2xl font-bold">أتممت المنهج كاملًا</h2>
              <p className="mt-2 max-w-md text-white/85">بارك الله فيك. شهاداتك جاهزة، وسنخبرك عند إضافة مراحل جديدة.</p>
            </div>
            <ButtonLink href="/learn/certificates" variant="secondary" className="mt-6 self-start">
              عرض الشهادات
            </ButtonLink>
          </section>
        ) : d.resume ? (
          <section className="relative flex flex-col justify-between overflow-hidden rounded-[var(--radius-lg)] bg-brand p-7 text-white">
            <div>
              <p className="text-sm text-white/65">{d.resume.started ? "تابع من حيث توقفت" : "ابدأ من هنا"}</p>
              <h2 className="mt-2 font-display text-[1.7rem] font-bold leading-snug">{d.resume.title}</h2>
              <p className="mt-1 text-sm text-white/75">
                {d.resume.seriesTitle} — {d.resume.subjectTitle}
              </p>
            </div>
            <ButtonLink href={`/learn/lessons/${d.resume.lessonId}`} variant="gold" size="lg" className="mt-8 self-start">
              <PlayCircle className="h-5 w-5" />
              {d.resume.started ? "متابعة الدرس" : "ابدأ الدرس الأول"}
            </ButtonLink>
          </section>
        ) : d.remaining ? (
          <section className="relative flex flex-col justify-between overflow-hidden rounded-[var(--radius-lg)] bg-brand p-7 text-white">
            <div>
              <p className="text-sm text-white/65">أنهيت دروس المرحلة — بقي القليل</p>
              <h2 className="mt-2 font-display text-[1.7rem] font-bold leading-snug">{d.remaining.title}</h2>
              <p className="mt-1 text-sm text-white/75">
                {d.remaining.kind === "book"
                  ? `كتاب مقرر في «${d.remaining.seriesTitle}» — قرأت ${d.remaining.percent}%`
                  : d.remaining.pending
                    ? `اختبار «${d.remaining.seriesTitle}» قيد التصحيح، وستصلك النتيجة بإشعار.`
                    : `الاختبار الختامي لـ«${d.remaining.seriesTitle}»`}
              </p>
            </div>
            {d.remaining.kind === "book" ? (
              <ButtonLink href={`/learn/series/${d.remaining.seriesId}#books-h`} variant="gold" size="lg" className="mt-8 self-start">
                <BookOpen className="h-5 w-5" />
                متابعة القراءة
              </ButtonLink>
            ) : (
              !d.remaining.pending && (
                <ButtonLink href={`/learn/tests/${d.remaining.id}`} variant="gold" size="lg" className="mt-8 self-start">
                  <ClipboardCheck className="h-5 w-5" />
                  إلى الاختبار
                </ButtonLink>
              )
            )}
          </section>
        ) : (
          <section className="rounded-[var(--radius-lg)] bg-brand p-7 text-white">
            <h2 className="font-display text-2xl font-bold">أنهيت دروس المرحلة</h2>
            <p className="mt-2 text-white/80">سيُفتح لك ما بعدها فور اكتمال متطلبات المرحلة.</p>
          </section>
        )}

        <section className="rounded-[var(--radius-lg)] border border-line bg-surface p-6">
          <div className="flex items-baseline justify-between">
            <h2 className="font-semibold text-ink">إنجاز المرحلة</h2>
            <span className="font-display text-3xl font-bold text-brand">{t.percent}%</span>
          </div>
          <ProgressBar value={t.percent} className="mt-3" label="إنجاز المرحلة" />
          <dl className="mt-5 grid grid-cols-3 gap-3 text-center">
            <Stat label="الدروس" done={t.lessonsDone} total={t.lessonsTotal} />
            <Stat label="الكتب" done={t.booksDone} total={t.booksTotal} />
            <Stat label="الاختبارات" done={t.testsPassed} total={t.testsTotal} />
          </dl>
          {d.pendingReviews > 0 && (
            <p className="mt-5 flex items-center gap-2 rounded-md bg-warning-100 px-3 py-2 text-sm text-warning">
              <Clock className="h-4 w-4 shrink-0" />
              {d.pendingReviews === 1 ? "لديك اختبار قيد التصحيح." : `لديك ${d.pendingReviews} اختبارات قيد التصحيح.`}
            </p>
          )}
          <p className="mt-5 text-xs leading-6 text-ink-faint">
            تنتقل للمرحلة التالية تلقائيًا بعد إتمام {lessonsWord(t.lessonsTotal)}، و{booksWord(t.booksTotal)}، والنجاح في {testsWord(t.testsTotal)}.
          </p>
        </section>
      </div>

      <section>
        <div className="mb-3 flex items-end justify-between">
          <h2 className="text-lg font-bold text-ink">مواد المرحلة</h2>
          <Link href="/learn/curriculum" className="flex items-center gap-1 text-sm font-medium text-brand-600 hover:underline">
            المنهج كاملًا <ArrowLeft className="h-4 w-4" />
          </Link>
        </div>
        <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-lg)] border border-line bg-surface">
          {d.current.subjects.map((su) => (
            <li key={su.stageSubjectId}>
              <div className="flex items-center gap-4 px-5 py-4">
                <ProgressRing value={su.tally.percent} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink">{su.title}</p>
                  <p className="truncate text-sm text-ink-faint">{su.series.map((x) => x.title).join("، ") || "لم تُضف سلاسل بعد"}</p>
                </div>
                {su.series[0] && (
                  <Link href={`/learn/series/${su.series[0].id}`} className="hidden text-sm font-medium text-brand-600 hover:underline sm:block">
                    فتح
                  </Link>
                )}
              </div>
              {su.series.length > 1 && (
                <ul className="border-t border-line bg-paper/50 px-5 py-2">
                  {su.series.map((se) => (
                    <li key={se.id} className="flex items-center justify-between py-1.5 text-sm">
                      <Link href={`/learn/series/${se.id}`} className="text-ink hover:text-brand-600 hover:underline">
                        {se.title}
                      </Link>
                      <span className="text-ink-faint">{se.tally.percent}%</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Stat({ label, done, total }: { label: string; done: number; total: number }) {
  return (
    <div className="rounded-md bg-paper px-2 py-3">
      <dt className="text-xs text-ink-faint">{label}</dt>
      <dd className="mt-0.5 font-semibold text-ink">
        {done} <span className="font-normal text-ink-faint">من {total}</span>
      </dd>
    </div>
  );
}
