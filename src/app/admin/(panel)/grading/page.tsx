import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { GradeForm } from "@/components/admin/grade-form";
import { EmptyState } from "@/components/ui/empty";
import { PageHeader } from "@/components/ui/panel";
import { PageSkeleton } from "@/components/ui/skeleton";
import { relativeTime } from "@/lib/format";
import { can } from "@/server/auth/permissions";
import { requireStaff } from "@/server/auth/session";
import { reviewQueue } from "@/server/services/grading";

export const metadata: Metadata = { title: "التصحيح" };

export default function GradingPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Queue />
    </Suspense>
  );
}

async function Queue() {
  const v = await requireStaff("grading.review");
  const queue = await reviewQueue();
  return (
    <div className="max-w-4xl">
      <PageHeader title="التصحيح" description="المحاولات التي فيها أسئلة مقالية، الأقدم أولًا. لا يستطيع الطالب إعادة الاختبار حتى تُعتمد نتيجته." />
      {queue.length === 0 ? (
        <EmptyState title="لا توجد محاولات تنتظر التصحيح">ستظهر هنا فور تسليم أي طالب لاختبار فيه سؤال مقالي.</EmptyState>
      ) : (
        <ol className="space-y-6">
          {queue.map((a) => (
            <li key={a.id} className="rounded-[var(--radius-lg)] border border-line bg-surface p-6">
              <header className="mb-5 flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-4">
                <div>
                  <h2 className="font-bold text-ink">{a.testTitle}</h2>
                  <p className="text-sm text-ink-faint">{a.seriesTitle}</p>
                </div>
                <div className="text-sm text-ink-soft">
                  {can(v.role, "students.view") ? (
                    <Link href={`/admin/students/${a.studentId}`} className="font-medium text-brand-600 hover:underline">
                      {a.studentName}
                    </Link>
                  ) : (
                    a.studentName
                  )}{" "}
                  — سلّم {a.submittedAt ? relativeTime(a.submittedAt) : ""}
                  <p className="text-xs text-ink-faint">
                    الأسئلة الآلية: {a.autoEarned} من {a.autoTotal}
                  </p>
                </div>
              </header>
              <GradeForm attemptId={a.id} essays={a.essays} autoEarned={a.autoEarned} autoTotal={a.autoTotal} passPercent={a.passPercent} />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
