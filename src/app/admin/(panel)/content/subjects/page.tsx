import type { Metadata } from "next";
import { Suspense } from "react";
import { FormDialogButton, SubjectForm } from "@/components/admin/content-forms";
import { Crumbs } from "@/components/admin/crumbs";
import { PageHeader } from "@/components/ui/panel";
import { PageSkeleton } from "@/components/ui/skeleton";
import { requireStaff } from "@/server/auth/session";
import { subjectsCatalog } from "@/server/services/content-admin";

export const metadata: Metadata = { title: "الأقسام" };

export default function SubjectsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Subjects />
    </Suspense>
  );
}

async function Subjects() {
  await requireStaff("content.manage");
  const subjects = await subjectsCatalog();
  return (
    <div className="max-w-3xl">
      <Crumbs items={[{ href: "/admin/content", label: "المحتوى" }, { label: "الأقسام" }]} />
      <PageHeader
        title="الأقسام"
        description="الفنون التي تُدرّس (العقيدة، الفقه...). القسم الواحد يُضاف لأكثر من مرحلة، ولكل مرحلة سلاسلها فيه."
        actions={
          <FormDialogButton label="قسم جديد" title="قسم جديد">
            <SubjectForm />
          </FormDialogButton>
        }
      />
      <ul className="divide-y divide-line rounded-[var(--radius-lg)] border border-line bg-surface">
        {subjects.map((s) => (
          <li key={s.id} className="flex items-center gap-3 px-5 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium text-ink">{s.title}</p>
              {s.description && <p className="text-sm text-ink-faint">{s.description}</p>}
            </div>
            <span className="text-sm text-ink-faint">في {s.stages} مرحلة</span>
            <FormDialogButton label="تعديل" title="تعديل القسم" variant="ghost" size="sm">
              <SubjectForm subject={s} />
            </FormDialogButton>
          </li>
        ))}
        {subjects.length === 0 && <li className="px-5 py-4 text-sm text-ink-faint">لا توجد أقسام بعد.</li>}
      </ul>
    </div>
  );
}
