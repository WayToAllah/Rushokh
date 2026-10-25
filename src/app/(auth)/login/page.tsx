import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthHeading } from "@/components/auth/heading";
import { LoginForm } from "@/components/auth/forms";
import { Skeleton } from "@/components/ui/skeleton";
import { isStaff } from "@/server/auth/permissions";
import { getViewer } from "@/server/auth/session";

export const metadata: Metadata = { title: "تسجيل الدخول" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <>
      <AuthHeading title="تسجيل الدخول">أهلًا بعودتك. ادخل ببريدك الإلكتروني وكلمة المرور.</AuthHeading>
      <Suspense fallback={<Skeleton className="h-72" />}>
        <Form searchParams={searchParams} />
      </Suspense>
      <p className="mt-8 text-center text-sm text-ink-soft">
        ليس لديك حساب؟{" "}
        <Link href="/register" className="font-semibold text-brand-600 hover:underline">
          أنشئ حسابًا جديدًا
        </Link>
      </p>
    </>
  );
}

async function Form({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const sp = await searchParams;
  const viewer = await getViewer();
  if (viewer) redirect(isStaff(viewer.role) ? "/admin" : "/learn");
  const next = typeof sp.next === "string" ? sp.next : undefined;
  const notice = sp.reset ? "تم تعيين كلمة المرور الجديدة. سجّل الدخول بها." : sp.verified ? "تم تأكيد بريدك. سجّل الدخول للمتابعة." : undefined;
  return <LoginForm next={next} notice={notice} />;
}
