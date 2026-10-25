import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { ChangePasswordForm, RevokeOtherSessionsButton, RevokeSessionButton } from "@/components/account/forms";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/panel";
import { PageSkeleton } from "@/components/ui/skeleton";
import { relativeTime } from "@/lib/format";
import { describeDevice } from "@/lib/user-agent";
import { auth } from "@/server/auth";
import { requireStaff } from "@/server/auth/session";

export const metadata: Metadata = { title: "الأمان" };

export default function AdminSecurityPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Body />
    </Suspense>
  );
}

async function Body() {
  const v = await requireStaff();
  const sessions = (await auth.api.listSessions({ headers: await headers() })).sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
  return (
    <div className="max-w-3xl space-y-10">
      <PageHeader title="الأمان وكلمة المرور" description="التحقق بخطوتين مفعّل لحسابك." />
      <section>
        <h2 className="mb-4 text-lg font-bold text-ink">تغيير كلمة المرور</h2>
        <ChangePasswordForm />
      </section>
      <section>
        <h2 className="mb-4 text-lg font-bold text-ink">الأجهزة</h2>
        <ul className="divide-y divide-line rounded-[var(--radius-lg)] border border-line bg-surface">
          {sessions.map((s) => (
            <li key={s.id} className="flex items-center gap-3 px-5 py-3">
              <div className="flex-1">
                <p className="font-medium text-ink">
                  {describeDevice(s.userAgent)} {s.id === v.sessionId && <Badge tone="brand">هذا الجهاز</Badge>}
                </p>
                <p className="text-xs text-ink-faint">آخر نشاط {relativeTime(s.updatedAt)}</p>
              </div>
              {s.id !== v.sessionId && <RevokeSessionButton sessionId={s.id} />}
            </li>
          ))}
        </ul>
        {sessions.length > 1 && (
          <div className="mt-3">
            <RevokeOtherSessionsButton />
          </div>
        )}
      </section>
    </div>
  );
}
