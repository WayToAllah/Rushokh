import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { AttemptForm } from "@/components/student/attempt-form";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty";
import { PageSkeleton } from "@/components/ui/skeleton";
import { requireStudent } from "@/server/auth/session";
import { UserError } from "@/server/errors";
import { getAttemptForSolving } from "@/server/services/tests";

export const metadata: Metadata = { title: "حل الاختبار" };

export default function AttemptRoute({ params }: PageProps<"/learn/attempts/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Attempt params={params} />
    </Suspense>
  );
}

async function Attempt({ params }: Pick<PageProps<"/learn/attempts/[id]">, "params">) {
  const attemptId = Number((await params).id);
  if (!Number.isInteger(attemptId)) notFound();
  const v = await requireStudent(`/learn/attempts/${attemptId}`);
  let d: Awaited<ReturnType<typeof getAttemptForSolving>>;
  try {
    d = await getAttemptForSolving(v.id, attemptId);
  } catch (e) {
    if (e instanceof UserError) return <EmptyState title={e.message} action={<ButtonLink href="/learn">العودة لرحلتي</ButtonLink>} />;
    throw e;
  }
  if (d.done) redirect(`/learn/results/${attemptId}`);
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-display text-[1.9rem] font-bold text-brand">{d.test.title}</h1>
      <p className="mb-4 text-sm text-ink-faint">النجاح من {d.test.passPercent}%</p>
      {d.test.instructions && <p className="prose-ar mb-4 text-sm text-ink-soft">{d.test.instructions}</p>}
      <AttemptForm attemptId={attemptId} questions={d.questions} initial={d.draft} deadline={d.deadline ? d.deadline.toISOString() : null} />
    </div>
  );
}
