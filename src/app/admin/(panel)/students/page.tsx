import type { Metadata } from "next";
import { Download } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { EmptyState } from "@/components/ui/empty";
import { PageHeader } from "@/components/ui/panel";
import { PageSkeleton } from "@/components/ui/skeleton";
import { formatDate, relativeTime } from "@/lib/format";
import { can } from "@/server/auth/permissions";
import { requireStaff } from "@/server/auth/session";
import { publishedStages } from "@/server/services/stages";
import { listStudents, type StudentFilter } from "@/server/services/students-admin";

export const metadata: Metadata = { title: "الطلاب" };

export default function StudentsPage({ searchParams }: PageProps<"/admin/students">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Students searchParams={searchParams} />
    </Suspense>
  );
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function Students({ searchParams }: { searchParams: PageProps<"/admin/students">["searchParams"] }) {
  const v = await requireStaff("students.view");
  const sp = await searchParams;
  const filter: StudentFilter = {
    q: one(sp.q)?.slice(0, 100) || undefined,
    stageId: Number(one(sp.stage)) || undefined,
    status: (["active", "suspended", "unverified"] as const).find((x) => x === one(sp.status)),
    sort: (["newest", "name", "activity"] as const).find((x) => x === one(sp.sort)) ?? "newest",
    page: Number(one(sp.page)) || 1,
  };
  const [{ rows, total, page, pages }, stages] = await Promise.all([listStudents(filter), publishedStages()]);
  const qs = (patch: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    const merged = { q: filter.q, stage: filter.stageId, status: filter.status, sort: filter.sort, page: filter.page, ...patch };
    for (const [k, val] of Object.entries(merged)) if (val !== undefined && val !== "" && !(k === "page" && val === 1)) p.set(k, String(val));
    const s = p.toString();
    return `/admin/students${s ? `?${s}` : ""}`;
  };

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="الطلاب"
        description={`${total} طالب`}
        actions={
          can(v.role, "reports.export") ? (
            <ButtonLink href="/admin/reports/students.xlsx" variant="secondary" prefetch={false}>
              <Download className="h-4 w-4" /> تصدير Excel
            </ButtonLink>
          ) : null
        }
      />
      <form
        className="mb-5 grid gap-3 rounded-[var(--radius-lg)] border border-line bg-surface p-4 sm:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_auto]"
        role="search"
      >
        <Input name="q" defaultValue={filter.q} placeholder="بحث بالاسم أو البريد أو الهاتف" aria-label="بحث" />
        <Select name="stage" defaultValue={filter.stageId ?? ""} aria-label="المرحلة">
          <option value="">كل المراحل</option>
          {stages.map((st) => (
            <option key={st.id} value={st.id}>
              {st.title}
            </option>
          ))}
        </Select>
        <Select name="status" defaultValue={filter.status ?? ""} aria-label="الحالة">
          <option value="">كل الحالات</option>
          <option value="active">فعّال</option>
          <option value="suspended">موقوف</option>
          <option value="unverified">بريد غير مؤكد</option>
        </Select>
        <Select name="sort" defaultValue={filter.sort} aria-label="الترتيب">
          <option value="newest">الأحدث تسجيلًا</option>
          <option value="activity">آخر نشاط</option>
          <option value="name">الاسم</option>
        </Select>
        <Button type="submit" variant="secondary">
          تطبيق
        </Button>
      </form>

      {rows.length === 0 ? (
        <EmptyState title="لا يوجد طلاب مطابقون">
          {filter.q || filter.stageId || filter.status ? (
            <Link href="/admin/students" className="text-brand-600 underline">
              مسح التصفية
            </Link>
          ) : (
            "لم يسجّل أحد بعد."
          )}
        </EmptyState>
      ) : (
        <>
          <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-line bg-surface">
            <table className="data-table">
              <thead>
                <tr>
                  <th>الطالب</th>
                  <th>المرحلة</th>
                  <th>الحالة</th>
                  <th>آخر نشاط</th>
                  <th>التسجيل</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link href={`/admin/students/${r.id}`} className="font-semibold text-brand-600 hover:underline">
                        {r.name}
                      </Link>
                      <p className="text-xs text-ink-faint" dir="ltr" style={{ textAlign: "right" }}>
                        {r.email}
                      </p>
                    </td>
                    <td>{r.stageTitle ?? "—"}</td>
                    <td className="space-x-1 space-x-reverse">
                      {r.status === "suspended" ? <Badge tone="danger">موقوف</Badge> : <Badge tone="success">فعّال</Badge>}
                      {!r.emailVerified && <Badge tone="warning">بريد غير مؤكد</Badge>}
                    </td>
                    <td className="text-ink-soft">{r.lastActive ? relativeTime(r.lastActive) : "—"}</td>
                    <td className="text-ink-soft">{formatDate(r.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <nav className="mt-4 flex items-center justify-between text-sm" aria-label="الصفحات">
              <span className="text-ink-faint">
                صفحة {page} من {pages}
              </span>
              <span className="flex gap-2">
                {page > 1 && (
                  <ButtonLink href={qs({ page: page - 1 })} variant="secondary" size="sm">
                    السابقة
                  </ButtonLink>
                )}
                {page < pages && (
                  <ButtonLink href={qs({ page: page + 1 })} variant="secondary" size="sm">
                    التالية
                  </ButtonLink>
                )}
              </span>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
