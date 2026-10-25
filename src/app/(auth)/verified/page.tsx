import type { Metadata } from "next";
import { CircleCheck, CircleAlert } from "lucide-react";
import { Suspense } from "react";
import { ResendVerificationByEmailForm } from "@/components/auth/forms";
import { ButtonLink } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getViewer } from "@/server/auth/session";

export const metadata: Metadata = { title: "تأكيد البريد" };

/** Where the confirmation link leads after clicking it: success (and signed in automatically) or an expired link */
export default function VerifiedPage({ searchParams }: PageProps<"/verified">) {
  return (
    <Suspense fallback={<Skeleton className="h-60" />}>
      <Body searchParams={searchParams} />
    </Suspense>
  );
}

async function Body({ searchParams }: { searchParams: PageProps<"/verified">["searchParams"] }) {
  const sp = await searchParams;
  if (sp.error) {
    return (
      <div>
        <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-full bg-danger-100 text-danger">
          <CircleAlert className="h-7 w-7" />
        </div>
        <h1 className="font-display text-[2rem] font-bold text-brand">الرابط لم يعد صالحًا</h1>
        <p className="mb-6 mt-2 leading-8 text-ink-soft">انتهت مدة رابط التأكيد أو استُخدم من قبل. اكتب بريدك لنرسل لك رابطًا جديدًا.</p>
        <ResendVerificationByEmailForm />
      </div>
    );
  }
  const viewer = await getViewer();
  return (
    <div>
      <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-full bg-success-100 text-success">
        <CircleCheck className="h-7 w-7" />
      </div>
      <h1 className="font-display text-[2rem] font-bold text-brand">تم تأكيد بريدك</h1>
      <p className="mb-8 mt-2 leading-8 text-ink-soft">
        {viewer ? `أهلًا بك يا ${viewer.name.split(" ")[0]}. حسابك جاهز، وأول مرحلة في انتظارك.` : "حسابك جاهز. سجّل الدخول لتبدأ."}
      </p>
      <ButtonLink href={viewer ? "/learn" : "/login?verified=1"} size="lg" className="w-full">
        {viewer ? "ابدأ التعلم" : "تسجيل الدخول"}
      </ButtonLink>
    </div>
  );
}
