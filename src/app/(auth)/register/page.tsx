import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthHeading } from "@/components/auth/heading";
import { RegisterForm } from "@/components/auth/forms";
import { FormAlert } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { env } from "@/server/env";
import { getSetting } from "@/server/services/settings";

export const metadata: Metadata = { title: "إنشاء حساب" };

export default function RegisterPage() {
  return (
    <>
      <AuthHeading title="إنشاء حساب">ابدأ رحلتك من المرحلة الأولى. بعد التسجيل ستصلك رسالة لتأكيد بريدك.</AuthHeading>
      <Suspense fallback={<Skeleton className="h-[34rem]" />}>
        <Body />
      </Suspense>
      <p className="mt-8 text-center text-sm text-ink-soft">
        لديك حساب بالفعل؟{" "}
        <Link href="/login" className="font-semibold text-brand-600 hover:underline">
          سجّل الدخول
        </Link>
      </p>
    </>
  );
}

async function Body() {
  if (!(await getSetting("registrationOpen"))) return <FormAlert tone="info">التسجيل مغلق حاليًا. تابعنا لمعرفة موعد فتح الدفعة القادمة.</FormAlert>;
  return <RegisterForm turnstileSiteKey={env.TURNSTILE_SITE_KEY} />;
}
