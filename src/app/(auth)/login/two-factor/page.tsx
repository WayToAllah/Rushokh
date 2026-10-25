import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthHeading } from "@/components/auth/heading";
import { TwoFactorForm } from "@/components/auth/forms";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "التحقق بخطوتين" };

export default function TwoFactorPage({ searchParams }: PageProps<"/login/two-factor">) {
  return (
    <>
      <AuthHeading title="التحقق بخطوتين">افتح تطبيق المصادقة على هاتفك واكتب الرمز الظاهر لحساب رسوخ.</AuthHeading>
      <Suspense fallback={<Skeleton className="h-56" />}>
        {searchParams.then((sp) => (
          <TwoFactorForm next={typeof sp.next === "string" ? sp.next : undefined} />
        ))}
      </Suspense>
      <p className="mt-8 text-center text-sm">
        <Link href="/login" className="text-brand-600 hover:underline">
          الرجوع لتسجيل الدخول
        </Link>
      </p>
    </>
  );
}
