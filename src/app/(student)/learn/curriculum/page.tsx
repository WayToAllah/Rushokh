import type { Metadata } from "next";
import { Lock } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { SanadChain } from "@/components/student/sanad-chain";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/panel";
import { ProgressBar, ProgressRing } from "@/components/ui/progress";
import { PageSkeleton } from "@/components/ui/skeleton";
import { requireStudent } from "@/server/auth/session";
import { curriculumOverview } from "@/server/services/student-views";

export const metadata: Metadata = { title: "المنهج" };

export default function CurriculumRoute() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Curriculum />
    </Suspense>
  );
}

async function Curriculum() {
  const v = await requireStudent("/learn/curriculum");
  const d = await curriculumOverview(v.id);
  return (
    <div>
      <PageHeader title="المنهج" description="المراحل بالترتيب. تُفتح كل مرحلة تلقائيًا بعد إتمام التي قبلها، ويمكنك الرجوع لأي مرحلة أتممتها." />
      <SanadChain nodes={d.chain} />
      <div className="mt-8 space-y-10">
        {d.stages.map((st) => (
          <section key={st.id} id={`stage-${st.id}`} className="scroll-mt-24" aria-labelledby={`stage-${st.id}-title`}>
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <h2 id={`stage-${st.id}-title`} className="font-display text-2xl font-bold text-brand">
                مرحلة {st.title}
              </h2>
              {st.status === "completed" && <Badge tone="gold">مكتملة</Badge>}
              {st.status === "current" && <Badge tone="brand">مرحلتك الحالية</Badge>}
              {st.status === "locked" && (
                <Badge>
                  <Lock className="h-3 w-3" /> مغلقة
                </Badge>
              )}
            </div>
            {st.description && <p className="mb-4 max-w-2xl text-sm text-ink-soft">{st.description}</p>}
            {st.tally && (
              <div className="mb-4 flex max-w-md items-center gap-3">
                <ProgressBar value={st.tally.percent} tone={st.status === "completed" ? "gold" : "brand"} label={`إنجاز مرحلة ${st.title}`} />
                <span className="text-sm font-semibold text-ink-soft">{st.tally.percent}%</span>
              </div>
            )}
            {st.status === "locked" ? (
              <p className="rounded-[var(--radius-md)] border border-dashed border-line-strong px-4 py-3 text-sm text-ink-faint">
                تُفتح هذه المرحلة بعد إتمام المرحلة التي قبلها.
              </p>
            ) : st.subjects.length === 0 ? (
              <p className="text-sm text-ink-faint">لم يُضف محتوى لهذه المرحلة بعد.</p>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {st.subjects.map((su) => (
                  <div key={su.stageSubjectId} className="rounded-[var(--radius-lg)] border border-line bg-surface">
                    <div className="flex items-center gap-3 border-b border-line px-5 py-4">
                      <ProgressRing value={su.tally.percent} size={40} />
                      <h3 className="font-semibold text-ink">{su.title}</h3>
                    </div>
                    <ul className="divide-y divide-line">
                      {su.series.map((se) => (
                        <li key={se.id}>
                          <Link href={`/learn/series/${se.id}`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm hover:bg-brand-50/60">
                            <span className="text-ink">{se.title}</span>
                            <span className="shrink-0 text-ink-faint">
                              {se.tally.lessonsDone} من {se.tally.lessonsTotal} درس
                            </span>
                          </Link>
                        </li>
                      ))}
                      {su.series.length === 0 && <li className="px-5 py-3 text-sm text-ink-faint">لم تُضف سلاسل بعد.</li>}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
