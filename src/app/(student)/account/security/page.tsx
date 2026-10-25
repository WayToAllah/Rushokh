import type { Metadata } from "next";
import { headers } from "next/headers";
import { Monitor } from "lucide-react";
import { Suspense } from "react";
import { ChangeEmailForm, ChangePasswordForm, DeleteAccountForm, RevokeOtherSessionsButton, RevokeSessionButton } from "@/components/account/forms";
import { Badge } from "@/components/ui/badge";
import { FormAlert } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { relativeTime } from "@/lib/format";
import { describeDevice } from "@/lib/user-agent";
import { auth } from "@/server/auth";
import { requireViewer } from "@/server/auth/session";

export const metadata: Metadata = { title: "الأمان والأجهزة" };

export default function SecurityPage({ searchParams }: PageProps<"/account/security">) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Body searchParams={searchParams} />
    </Suspense>
  );
}

function Section({ title, description, children, tone }: { title: string; description?: string; children: React.ReactNode; tone?: "danger" }) {
  return (
    <section className={tone === "danger" ? "rounded-[var(--radius-lg)] border border-danger/30 p-6" : "border-b border-line pb-10"}>
      <h2 className={tone === "danger" ? "text-lg font-bold text-danger" : "text-lg font-bold text-ink"}>{title}</h2>
      {description && <p className="mb-5 mt-1 text-sm text-ink-soft">{description}</p>}
      {children}
    </section>
  );
}

async function Body({ searchParams }: { searchParams: PageProps<"/account/security">["searchParams"] }) {
  const sp = await searchParams;
  const v = await requireViewer("/account/security");
  const sessions = await auth.api.listSessions({ headers: await headers() });
  const sorted = [...sessions].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  return (
    <div className="space-y-10">
      {sp.email === "changed" && <FormAlert tone="success">تم تغيير بريدك الإلكتروني.</FormAlert>}
      <Section title="كلمة المرور" description="عند تغييرها يُسجَّل خروجك من كل الأجهزة الأخرى.">
        <ChangePasswordForm />
      </Section>
      <Section title="البريد الإلكتروني" description="نرسل رابط تأكيد إلى البريد الجديد، ولا يتغير بريدك حتى تفتحه.">
        <ChangeEmailForm current={v.email} />
      </Section>
      <Section title="الأجهزة المسجّل دخولك منها" description="إن رأيت جهازًا لا تعرفه، فسجّل الخروج منه ثم غيّر كلمة المرور.">
        <ul className="divide-y divide-line rounded-[var(--radius-lg)] border border-line bg-surface">
          {sorted.map((s) => {
            const current = s.id === v.sessionId;
            return (
              <li key={s.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                <Monitor className="h-5 w-5 text-ink-faint" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-ink">
                    {describeDevice(s.userAgent)} {current && <Badge tone="brand">هذا الجهاز</Badge>}
                  </p>
                  <p className="text-xs text-ink-faint">آخر نشاط {relativeTime(s.updatedAt)}</p>
                </div>
                {!current && <RevokeSessionButton sessionId={s.id} />}
              </li>
            );
          })}
        </ul>
        {sorted.length > 1 && (
          <div className="mt-3">
            <RevokeOtherSessionsButton />
          </div>
        )}
      </Section>
      {v.role === "student" && (
        <Section title="حذف الحساب" tone="danger" description="تُحذف بياناتك الشخصية وملاحظاتك نهائيًا، وتُلغى شهاداتك. لا يمكن التراجع عن ذلك.">
          <DeleteAccountForm />
        </Section>
      )}
    </div>
  );
}
