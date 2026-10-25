import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Crumbs } from "@/components/admin/crumbs";
import { StudentActions } from "@/components/admin/student-actions";
import { Badge } from "@/components/ui/badge";
import { ProgressBar } from "@/components/ui/progress";
import { PageSkeleton } from "@/components/ui/skeleton";
import { formatDate, formatDateTime, relativeTime } from "@/lib/format";
import { describeDevice } from "@/lib/user-agent";
import { can } from "@/server/auth/permissions";
import { requireStaff } from "@/server/auth/session";
import { studentDetail } from "@/server/services/students-admin";

export const metadata: Metadata = { title: "طالب" };

export default function StudentPage({ params }: PageProps<"/admin/students/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Student params={params} />
    </Suspense>
  );
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-ink-faint">{label}</dt>
      <dd className="mt-0.5 text-sm text-ink">{children || "—"}</dd>
    </div>
  );
}

async function Student({ params }: Pick<PageProps<"/admin/students/[id]">, "params">) {
  const v = await requireStaff("students.view");
  const { id } = await params;
  const d = await studentDetail(id);
  if (!d || d.user.deletedAt) notFound();
  const u = d.user;
  const p = d.profile;
  return (
    <div className="max-w-5xl">
      <Crumbs items={[{ href: "/admin/students", label: "الطلاب" }, { label: u.name }]} />
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="font-display text-[1.9rem] font-bold text-brand">{u.name}</h1>
        {u.status === "suspended" ? <Badge tone="danger">موقوف</Badge> : <Badge tone="success">فعّال</Badge>}
        {!u.emailVerified && <Badge tone="warning">البريد غير مؤكد</Badge>}
      </div>
      {u.status === "suspended" && u.suspendedReason && <p className="mb-4 text-sm text-danger">سبب الإيقاف: {u.suspendedReason}</p>}
      {can(v.role, "students.manage") && (
        <div className="mb-8">
          <StudentActions
            userId={u.id}
            name={u.name}
            suspended={u.status === "suspended"}
            verified={u.emailVerified}
            stages={d.stages.map((s) => ({ id: s.id, title: s.title }))}
            currentStageId={p?.currentStageId ?? null}
          />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-8">
          <section>
            <h2 className="mb-3 font-bold text-ink">التقدم في المراحل</h2>
            <ul className="divide-y divide-line rounded-[var(--radius-lg)] border border-line bg-surface">
              {d.stages.map((st) => (
                <li key={st.id} className="px-5 py-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium text-ink">
                      {st.title} {st.status === "current" && <Badge tone="brand">الحالية</Badge>}
                    </span>
                    <span className="text-sm text-ink-soft">{st.status === "locked" ? "لم يصلها" : `${st.tally.percent}%`}</span>
                  </div>
                  {st.status !== "locked" && (
                    <>
                      <ProgressBar value={st.tally.percent} className="mt-2" tone={st.tally.complete ? "gold" : "brand"} label={`التقدم في ${st.title}`} />
                      <p className="mt-1.5 text-xs text-ink-faint">
                        {st.tally.lessonsDone} من {st.tally.lessonsTotal} درس — {st.tally.booksDone} من {st.tally.booksTotal} كتاب — {st.tally.testsPassed} من{" "}
                        {st.tally.testsTotal} اختبار
                      </p>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2 className="mb-3 font-bold text-ink">الاختبارات</h2>
            {d.attempts.length === 0 ? (
              <p className="text-sm text-ink-faint">لم يؤدّ أي اختبار بعد.</p>
            ) : (
              <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-line bg-surface">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>الاختبار</th>
                      <th>النتيجة</th>
                      <th>التاريخ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.attempts.map((a) => (
                      <tr key={a.id}>
                        <td>{a.testTitle}</td>
                        <td>
                          {a.status === "pending_review" ? (
                            <Badge tone="warning">قيد التصحيح</Badge>
                          ) : (
                            <Badge tone={a.passed ? "success" : "danger"}>{a.score}%</Badge>
                          )}
                        </td>
                        <td className="text-ink-soft">{formatDateTime(a.submittedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
        <aside className="space-y-6">
          <section className="rounded-[var(--radius-lg)] border border-line bg-surface p-5">
            <dl className="space-y-3">
              <Info label="البريد">
                <bdi dir="ltr">{u.email}</bdi>
              </Info>
              <Info label="الهاتف">{p?.phone ? <bdi dir="ltr">{p.phone}</bdi> : null}</Info>
              <Info label="النوع">{p?.gender === "female" ? "أنثى" : p?.gender === "male" ? "ذكر" : null}</Info>
              <Info label="سنة الميلاد">{p?.birthYear}</Info>
              <Info label="المدينة">{p?.city}</Info>
              <Info label="تاريخ التسجيل">{formatDate(u.createdAt)}</Info>
              <Info label="مشاركات في النقاش">{d.commentsCount}</Info>
            </dl>
          </section>
          <section className="rounded-[var(--radius-lg)] border border-line bg-surface p-5">
            <h2 className="mb-2 text-sm font-bold text-ink">الشهادات</h2>
            {d.certificates.length === 0 ? (
              <p className="text-sm text-ink-faint">لا توجد.</p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {d.certificates.map((c) => (
                  <li key={c.id} className="flex justify-between gap-2">
                    <Link
                      href={`/certificates/${c.certificateCode}`}
                      target="_blank"
                      className={c.revokedAt ? "text-ink-faint line-through" : "text-brand-600 hover:underline"}
                    >
                      {c.snapshot.stageTitle}
                    </Link>
                    <span className="text-ink-faint">{formatDate(c.completedAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="rounded-[var(--radius-lg)] border border-line bg-surface p-5">
            <h2 className="mb-2 text-sm font-bold text-ink">الأجهزة المسجّل منها</h2>
            {d.sessions.length === 0 ? (
              <p className="text-sm text-ink-faint">لا توجد جلسات نشطة.</p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {d.sessions.map((s) => (
                  <li key={s.id} className="flex justify-between gap-2">
                    <span className="text-ink">{describeDevice(s.userAgent)}</span>
                    <span className="text-ink-faint">{relativeTime(s.updatedAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
