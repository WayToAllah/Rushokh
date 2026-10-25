import type { Metadata } from "next";
import { Suspense } from "react";
import { ProfileForm } from "@/components/account/forms";
import { Skeleton } from "@/components/ui/skeleton";
import { requireStudent } from "@/server/auth/session";
import { getProfile } from "@/server/services/account";

export const metadata: Metadata = { title: "بياناتي" };

export default function ProfilePage() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Body />
    </Suspense>
  );
}

async function Body() {
  const v = await requireStudent("/account");
  const p = await getProfile(v.id);
  if (!p) return null;
  return <ProfileForm profile={p} />;
}
