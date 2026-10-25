import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormDialogButton, StageForm } from "@/components/admin/content-forms";
import { MoveButtons, StatusBadge } from "@/components/admin/controls";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty";
import { PageHeader } from "@/components/ui/panel";
import { PageSkeleton } from "@/components/ui/skeleton";
import { requireStaff } from "@/server/auth/session";
import { stagesOverview } from "@/server/services/content-admin";

export const metadata: Metadata = { title: "المحتوى" };

export default function ContentPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Stages />
    </Suspense>
  );
}

async function Stages() {
  await requireStaff("content.manage");
  const stages = await stagesOverview();
  return (
    <div className="max-w-5xl">
      <PageHeader
        title="المحتوى"
        description="المراحل بترتيب دراستها. كل عنصر جديد يبدأ مسودة ولا يراه الطلاب حتى تنشره."
        actions={
          <>
            <ButtonLink href="/admin/content/subjects" variant="secondary">
              الأقسام
            </ButtonLink>
            <ButtonLink href="/admin/content/archive" variant="ghost">
              الأرشيف
            </ButtonLink>
            <FormDialogButton label="مرحلة جديدة" title="مرحلة جديدة">
              <StageForm />
            </FormDialogButton>
          </>
        }
      />
      {stages.length === 0 ? (
        <EmptyState title="لا توجد مراحل بعد">ابدأ بإنشاء المرحلة الأولى، ثم أضف لها الأقسام والسلاسل والدروس.</EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-line bg-surface">
          <table className="data-table">
            <thead>
              <tr>
                <th className="w-20">الترتيب</th>
                <th>المرحلة</th>
                <th>الحالة</th>
                <th>الأقسام</th>
                <th>السلاسل</th>
                <th>الدروس</th>
                <th>طلاب فيها الآن</th>
              </tr>
            </thead>
            <tbody>
              {stages.map((st, i) => (
                <tr key={st.id}>
                  <td>
                    <MoveButtons kind="stage" id={st.id} first={i === 0} last={i === stages.length - 1} />
                  </td>
                  <td>
                    <Link href={`/admin/content/stages/${st.id}`} className="font-semibold text-brand-600 hover:underline">
                      {st.title}
                    </Link>
                  </td>
                  <td>
                    <StatusBadge status={st.status} />
                  </td>
                  <td className="tabular-nums">{st.counts.subjects}</td>
                  <td className="tabular-nums">{st.counts.series}</td>
                  <td className="tabular-nums">{st.counts.lessons}</td>
                  <td className="tabular-nums">{st.counts.students}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
