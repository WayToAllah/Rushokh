import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthHeading } from "@/components/auth/heading";
import { InviteForm } from "@/components/auth/invite-form";
import { ButtonLink } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { ROLE_LABELS } from "@/server/auth/permissions";
import { getViewer } from "@/server/auth/session";
import { findInvite } from "@/server/services/staff";

export const metadata: Metadata = { title: "دعوة للانضمام", robots: { index: false } };

export default function InvitePage({ params }: PageProps<"/invite/[token]">) {
  return (
    <Suspense fallback={<Skeleton className="h-80" />}>
      <Body params={params} />
    </Suspense>
  );
}

async function Body({ params }: { params: PageProps<"/invite/[token]">["params"] }) {
  const { token } = await params;
  const found = await findInvite(token);
  if (found.status !== "ok") {
    return (
      <>
        <AuthHeading title="الدعوة غير صالحة" />
        <FormAlert>انتهت مدة هذه الدعوة أو أُلغيت أو استُخدمت من قبل. اطلب من مدير المنصة دعوة جديدة.</FormAlert>
      </>
    );
  }
  const viewer = found.hasAccount ? await getViewer() : null;
  const signedInAsInvitee = !!viewer && viewer.email.toLowerCase() === found.invite.email;
  return (
    <>
      <AuthHeading title="انضم إلى فريق رسوخ">
        {found.inviterName ? `دعاك ${found.inviterName}` : "تمت دعوتك"} للانضمام بصفة <strong>{ROLE_LABELS[found.invite.role]}</strong>.
      </AuthHeading>
      {found.hasAccount && !signedInAsInvitee ? (
        <div className="space-y-4">
          <FormAlert tone="info">لديك حساب بهذا البريد بالفعل. سجّل الدخول به أولًا، ثم ستعود لهذه الصفحة لقبول الدعوة.</FormAlert>
          <ButtonLink href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`} className="w-full" size="lg">
            تسجيل الدخول
          </ButtonLink>
        </div>
      ) : (
        <InviteForm token={token} email={found.invite.email} existing={found.hasAccount} />
      )}
      <p className="mt-6 text-xs leading-6 text-ink-faint">بعد القبول ستُطلب منك تهيئة التحقق بخطوتين، وهو إلزامي لكل أعضاء فريق الإدارة.</p>
    </>
  );
}
