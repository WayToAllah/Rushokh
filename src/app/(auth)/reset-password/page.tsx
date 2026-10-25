import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthHeading } from "@/components/auth/heading";
import { ResetPasswordForm } from "@/components/auth/forms";
import { ButtonLink } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "تعيين كلمة مرور جديدة" };

export default function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  return (
    <>
      <AuthHeading title="كلمة مرور جديدة">اختر كلمة مرور قوية لا تستخدمها في مواقع أخرى.</AuthHeading>
      <Suspense fallback={<Skeleton className="h-60" />}>
        {searchParams.then((sp) => {
          const token = typeof sp.token === "string" ? sp.token : "";
          if (!token || sp.error) {
            return (
              <div className="space-y-4">
                <FormAlert>الرابط غير صالح أو انتهت مدته (الرابط صالح 30 دقيقة ويُستخدم مرة واحدة).</FormAlert>
                <ButtonLink href="/forgot-password" className="w-full" size="lg">
                  اطلب رابطًا جديدًا
                </ButtonLink>
              </div>
            );
          }
          return <ResetPasswordForm token={token} />;
        })}
      </Suspense>
    </>
  );
}
