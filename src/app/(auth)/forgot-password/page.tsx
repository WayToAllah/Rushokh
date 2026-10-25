import type { Metadata } from "next";
import Link from "next/link";
import { AuthHeading } from "@/components/auth/heading";
import { ForgotPasswordForm } from "@/components/auth/forms";
import { env } from "@/server/env";

export const metadata: Metadata = { title: "نسيت كلمة المرور" };

export default function ForgotPasswordPage() {
  return (
    <>
      <AuthHeading title="نسيت كلمة المرور؟">اكتب بريدك المسجل، وسنرسل لك رابطًا لتعيين كلمة مرور جديدة.</AuthHeading>
      <ForgotPasswordForm turnstileSiteKey={env.TURNSTILE_SITE_KEY} />
      <p className="mt-8 text-center text-sm">
        <Link href="/login" className="text-brand-600 hover:underline">
          تذكرتها؟ ارجع لتسجيل الدخول
        </Link>
      </p>
    </>
  );
}
