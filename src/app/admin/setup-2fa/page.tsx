import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { TwoFactorSetup } from "@/components/admin/two-factor-setup";
import { Brand } from "@/components/brand";
import { Skeleton } from "@/components/ui/skeleton";
import { requireStaff } from "@/server/auth/session";

export const metadata: Metadata = { title: "تفعيل التحقق بخطوتين" };

/** Mandatory for the admin team before entering the panel: access to students' data needs more than a password */
export default function Setup2faPage() {
  return (
    <main className="mx-auto max-w-xl px-5 py-10">
      <Brand />
      <h1 className="mt-10 font-display text-3xl font-bold text-brand">تفعيل التحقق بخطوتين</h1>
      <p className="mt-2 text-ink-soft">لحماية بيانات الطلاب، يلزم كل أعضاء فريق الإدارة تفعيل التحقق بخطوتين قبل دخول لوحة الإدارة.</p>
      <div className="mt-8 rounded-[var(--radius-lg)] border border-line bg-surface p-6">
        <Suspense fallback={<Skeleton className="h-40" />}>
          <Gate />
        </Suspense>
      </div>
    </main>
  );
}

async function Gate() {
  const v = await requireStaff("admin.access", { allowWithout2fa: true });
  if (v.twoFactorEnabled) redirect("/admin");
  return <TwoFactorSetup />;
}
