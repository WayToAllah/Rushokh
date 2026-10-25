import type { Metadata } from "next";
import { CircleCheck, CircleX, Clock, MessageSquareText } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty";
import { PageSkeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import { requireStudent } from "@/server/auth/session";
import { UserError } from "@/server/errors";
import { getAttemptResult } from "@/server/services/tests";

export const metadata: Metadata = { title: "النتيجة" };

export default function ResultRoute({ params, searchParams }: PageProps<"/learn/results/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Result params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const pts = (n: number | null) => (n == null ? "" : String(Math.round(n * 10) / 10));

async function Result({ params, searchParams }: Pick<PageProps<"/learn/results/[id]">, "params" | "searchParams">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const attemptId = Number(id);
  if (!Number.isInteger(attemptId)) notFound();
  const v = await requireStudent(`/learn/results/${attemptId}`);
  let d: Awaited<ReturnType<typeof getAttemptResult>>;
  try {
    d = await getAttemptResult(v.id, attemptId);
  } catch (e) {
    if (e instanceof UserError) return <EmptyState title={e.message} />;
    throw e;
  }
  if (d.inProgress) redirect(`/learn/attempts/${attemptId}`);
  const pending = d.attempt.status === "pending_review";
  const completed = typeof sp.completed === "string" ? sp.completed : null;
  const backHref = d.test.lessonId ? `/learn/lessons/${d.test.lessonId}?tab=questions` : `/learn/series/${d.test.seriesId}`;

  return (
    <div className="mx-auto max-w-3xl">
      {completed && (
        <div className="mb-6 rounded-[var(--radius-lg)] bg-gold p-5 text-white">
          <p className="font-display text-xl font-bold">مبارك! أتممت مرحلة {completed}</p>
          <p className="mt-1 text-sm text-white/85">شهادتك جاهزة في صفحة شهاداتي.</p>
        </div>
      )}
      <section
        className={cn(
          "rounded-[var(--radius-lg)] p-7 text-center",
          pending ? "bg-warning-100 text-warning" : d.attempt.passed ? "bg-success-100 text-success" : "bg-danger-100 text-danger",
        )}
      >
        {pending ? (
          <Clock className="mx-auto h-10 w-10" />
        ) : d.attempt.passed ? (
          <CircleCheck className="mx-auto h-10 w-10" />
        ) : (
          <CircleX className="mx-auto h-10 w-10" />
        )}
        <h1 className="mt-3 font-display text-2xl font-bold">
          {pending ? "تم التسليم، والتصحيح جارٍ" : d.attempt.passed ? "أحسنت، نجحت في الاختبار" : "لم تبلغ درجة النجاح هذه المرة"}
        </h1>
        <p className="mt-2 text-sm">
          {d.test.title}
          {!pending && (
            <>
              {" "}
              — درجتك <strong className="text-lg">{d.attempt.score}%</strong> والنجاح من {d.test.passPercent}%
            </>
          )}
        </p>
        {pending && <p className="mt-2 text-sm">ستصلك رسالة وإشعار عند صدور النتيجة النهائية.</p>}
        <p className="mt-1 text-xs opacity-75">{formatDateTime(d.attempt.submittedAt)}</p>
      </section>

      <div className="mt-6 flex flex-wrap gap-2">
        <ButtonLink href={backHref} variant="secondary">
          العودة للدرس
        </ButtonLink>
        {!pending && !d.attempt.passed && (
          <ButtonLink href={`/learn/tests/${d.test.id}`} variant="primary">
            المحاولة من جديد
          </ButtonLink>
        )}
      </div>

      <section className="mt-10">
        <h2 className="mb-1 text-lg font-bold text-ink">تفاصيل الإجابات</h2>
        {!d.reveal && (
          <p className="mb-4 text-sm text-ink-soft">
            {d.attempt.passed ? "" : "تظهر الإجابات الصحيحة وتصحيح كل سؤال بعد نجاحك في الاختبار، حتى يكون الاختبار مقياسًا حقيقيًا لفهمك."}
          </p>
        )}
        <ol className="mt-4 space-y-3">
          {d.items.map((it, i) => (
            <li key={i} className="rounded-[var(--radius-lg)] border border-line bg-surface p-5">
              <div className="flex items-start justify-between gap-3">
                <p className="font-medium leading-7 text-ink">
                  {i + 1}. {it.question}
                </p>
                {it.pending ? (
                  <Badge tone="warning">قيد التصحيح</Badge>
                ) : it.correct === true ? (
                  <Badge tone="success">صحيحة</Badge>
                ) : it.correct === false ? (
                  <Badge tone={(it.points ?? 0) > 0 ? "warning" : "danger"}>{(it.points ?? 0) > 0 ? "جزئية" : "خاطئة"}</Badge>
                ) : null}
              </div>
              <p className="mt-2 text-sm text-ink-soft">
                إجابتك: <span className="whitespace-pre-wrap text-ink">{it.yourAnswer ?? "لم تُجب"}</span>
              </p>
              {it.correctAnswer && it.correct === false && <p className="mt-1 text-sm text-success">الإجابة الصحيحة: {it.correctAnswer}</p>}
              {it.points != null && (
                <p className="mt-1 text-xs text-ink-faint">
                  الدرجة: {pts(it.points)} من {it.maxPoints}
                </p>
              )}
              {it.explanation && <p className="mt-3 rounded-md bg-paper p-3 text-sm leading-7 text-ink-soft">{it.explanation}</p>}
              {it.feedback && (
                <p className="mt-3 flex gap-2 rounded-md bg-brand-50 p-3 text-sm leading-7 text-brand-600">
                  <MessageSquareText className="mt-1 h-4 w-4 shrink-0" />
                  {it.feedback}
                </p>
              )}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
