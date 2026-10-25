import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsForm } from "@/components/admin/settings-form";
import { PageHeader } from "@/components/ui/panel";
import { PageSkeleton } from "@/components/ui/skeleton";
import { requireStaff } from "@/server/auth/session";
import { getAllSettings } from "@/server/services/settings";

export const metadata: Metadata = { title: "الإعدادات" };

export default function SettingsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Body />
    </Suspense>
  );
}

async function Body() {
  await requireStaff("settings.manage");
  const settings = await getAllSettings();
  return (
    <div className="max-w-2xl">
      <PageHeader title="الإعدادات" />
      <div className="rounded-[var(--radius-lg)] border border-line bg-surface p-6">
        <SettingsForm settings={settings} />
      </div>
    </div>
  );
}
