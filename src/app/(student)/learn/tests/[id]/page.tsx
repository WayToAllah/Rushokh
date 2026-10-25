import type { Metadata } from "next";
import { Clock, ListChecks, RotateCcw, Target, Timer } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StartTestButton } from "@/components/student/start-test";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty";
import { FormAlert } from "@/components/ui/field";
import { PageSkeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/format";
import { requireStudent } from "@/server/auth/session";
import { UserError } from "@/server/errors";
import { eligibilityMessage, getTestOverview } from "@/server/services/tests";

export const metadata: Metadata = { title: "اختبار" };

export default function TestRoute({ params }: PageProps<"/learn/tests/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Overview params={params} />
    </Suspense>
  );
}

async function Overview({ params }: Pick<PageProps<"/learn/tests/[id]">, "params">) {
  const testId = Number((await params).id);
  if (!Number.isInteger(testId)) notFound();
  const v = await requireStudent(`/learn/tests/${testId}`);
  let d: Awaited<ReturnType<typeof getTestOverview>>;
  try {
    d = await getTestOverview(v.id, testId);
  } catch (e) {
    if (e instanceof UserError) return <EmptyState title={e.message} action={<ButtonLink href="/learn">العودة لرحلتي</ButtonLink>} />;
    throw e;
  }
  const { test, eligibility: el } = d;
  const back = d.place.lesson
    ? { href: `/learn/lessons/${d.place.lesson.id}?tab=questions`, label: `العودة إلى ${d.place.lesson.title}` }
    : { href: `/learn/series/${d.place.seriesId}`, label: `العودة إلى ${d.place.series}` };

  return (
    <div className="mx-auto max-w-2xl">
      <Link href={back.href as "/"} className="text-sm text-ink-faint hover:text-brand-600 hover:underline">
        {back.label}
      </Link>
      <h1 className="mt-2 font-display text-[2rem] font-bold text-brand">{test.title}</h1>
      <p className="text-sm text-ink-faint">
        {d.place.series} — {d.place.subject}
      </p>
      {d.passed && (
        <Badge tone="success" className="mt-3">
          نجحت في هذا الاختبار
        </Badge>
      )}

      <ul className="mt-6 grid gap-3 sm:grid-cols-2">
        <Rule icon={<ListChecks className="h-4 w-4" />}>{test.questionCount} سؤال</Rule>
        <Rule icon={<Target className="h-4 w-4" />}>النجاح من {test.passPercent}%</Rule>
        {test.timeLimitMinutes ? <Rule icon={<Timer className="h-4 w-4" />}>المدة {test.timeLimitMinutes} دقيقة</Rule> : null}
        <Rule icon={<RotateCcw className="h-4 w-4" />}>
          {test.maxAttempts ? `${test.maxAttempts} محاولات كحد أقصى` : "محاولات غير محدودة"}
          {test.cooldownMinutes ? `، وانتظار ${test.cooldownMinutes} دقيقة بعد الرسوب` : ""}
        </Rule>
      </ul>

      {test.instructions && <p className="prose-ar mt-6 rounded-[var(--radius-md)] bg-surface p-4 text-sm text-ink-soft">{test.instructions}</p>}
      <p className="mt-6 text-sm leading-7 text-ink-soft">
        تُحفظ إجاباتك تلقائيًا أثناء الحل، فلا تضيع إن أُغلقت الصفحة. ويُرتّب كل اختبار بترتيب مختلف لكل محاولة.
      </p>

      <div className="mt-6">
        {el.ok ? (
          <StartTestButton testId={test.id} label={el.resumeAttempt ? "أكمل المحاولة الحالية" : d.attempts.length ? "محاولة جديدة" : "ابدأ الاختبار"} />
        ) : (
          <FormAlert tone={el.reason === "pending_review" ? "info" : "danger"}>
            {eligibilityMessage(el)}
            {el.reason === "cooldown" && el.retryAt && (
              <span className="mt-1 flex items-center gap-1.5">
                <Clock className="h-4 w-4" /> متاحة من {formatDateTime(el.retryAt)}
              </span>
            )}
          </FormAlert>
        )}
        {el.ok && !el.resumeAttempt && el.attemptsLeft != null && <p className="mt-2 text-sm text-ink-faint">متبقٍ لك {el.attemptsLeft} من المحاولات.</p>}
      </div>

      {d.attempts.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 font-bold text-ink">محاولاتك السابقة</h2>
          <ul className="divide-y divide-line rounded-[var(--radius-lg)] border border-line bg-surface">
            {d.attempts.map((a) => (
              <li key={a.id}>
                <Link href={`/learn/results/${a.id}`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm hover:bg-brand-50/60">
                  <span className="text-ink-soft">{formatDateTime(a.submittedAt)}</span>
                  {a.status === "pending_review" ? <Badge tone="warning">قيد التصحيح</Badge> : <Badge tone={a.passed ? "success" : "danger"}>{a.score}%</Badge>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Rule({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-2.5 rounded-[var(--radius-md)] border border-line bg-surface px-4 py-3 text-sm text-ink">
      <span className="text-brand-500">{icon}</span>
      {children}
    </li>
  );
}
