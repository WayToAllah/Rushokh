import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { MailCheck } from "lucide-react";
import { ResendVerificationForm } from "@/components/auth/forms";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "تأكيد البريد" };

export default function CheckEmailPage({ searchParams }: PageProps<"/check-email">) {
  return (
    <div>
      <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-600">
        <MailCheck className="h-7 w-7" />
      </div>
      <h1 className="font-display text-[2rem] font-bold text-brand">افتح بريدك</h1>
      <Suspense fallback={<Skeleton className="mt-4 h-40" />}>
        {searchParams.then((sp) => {
          const email = typeof sp.email === "string" ? sp.email : "";
          return (
            <>
              <p className="mt-2 leading-8 text-ink-soft">
                أرسلنا رابط تأكيد إلى{" "}
                <bdi dir="ltr" className="font-semibold text-ink">
                  {email || "بريدك"}
                </bdi>
                . افتح الرسالة واضغط «تأكيد البريد» لتفعيل حسابك والدخول.
              </p>
              <ul className="mt-5 space-y-1.5 text-sm text-ink-soft">
                <li>• الرابط صالح لمدة ساعة.</li>
                <li>• إن لم تجد الرسالة، فابحث في مجلد الرسائل غير المرغوب فيها (Spam).</li>
              </ul>
              {email && (
                <div className="mt-7">
                  <ResendVerificationForm email={email} />
                </div>
              )}
            </>
          );
        })}
      </Suspense>
      <p className="mt-8 text-center text-sm">
        <Link href="/register" className="text-brand-600 hover:underline">
          كتبت البريد خطأ؟ سجّل من جديد
        </Link>
      </p>
    </div>
  );
}
