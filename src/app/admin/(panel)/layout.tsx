import Link from "next/link";
import { Suspense } from "react";
import { Seal } from "@/components/brand";
import { SidebarNav, type NavItem } from "@/components/admin/sidebar-nav";
import { UserMenu } from "@/components/shell/user-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { can, ROLE_LABELS } from "@/server/auth/permissions";
import { requireStaff } from "@/server/auth/session";
import { discussionsInbox } from "@/server/services/comments";
import { pendingReviewCount } from "@/server/services/grading";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <div className="bg-brand">
        <aside className="text-white lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto">
          <div className="flex items-center gap-2.5 px-5 py-5">
            <span className="rounded-full bg-paper p-0.5">
              <Seal className="h-8 w-8" />
            </span>
            <Link href="/admin" className="leading-tight">
              <span className="block font-display text-xl font-bold">رسوخ</span>
              <span className="block text-xs text-white/60">لوحة الإدارة</span>
            </Link>
          </div>
          {/* On the phone the menu collapses under a button, and on large screens it's fixed on the side */}
          <details className="group px-3 pb-3 lg:hidden">
            <summary className="cursor-pointer list-none rounded-md px-3 py-2 text-sm text-white/80 hover:bg-white/8 [&::-webkit-details-marker]:hidden">
              القائمة ▾
            </summary>
            <Suspense fallback={<Skeleton className="h-72 bg-white/10" />}>
              <Nav />
            </Suspense>
          </details>
          <div className="hidden px-3 pb-5 lg:block">
            <Suspense fallback={<Skeleton className="h-72 bg-white/10" />}>
              <Nav />
            </Suspense>
          </div>
        </aside>
      </div>
      <div className="flex min-w-0 flex-col">
        <header className="flex h-16 items-center justify-between gap-4 border-b border-line bg-paper px-4 sm:px-8">
          <Link href="/" className="text-sm text-ink-faint hover:text-ink">
            عرض الموقع
          </Link>
          <Suspense fallback={<Skeleton className="h-9 w-40 rounded-full" />}>
            <Account />
          </Suspense>
        </header>
        <main id="main" className="flex-1 px-4 py-8 sm:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}

async function Nav() {
  const v = await requireStaff();
  const [pending, inbox] = await Promise.all([
    can(v.role, "grading.review") ? pendingReviewCount() : Promise.resolve(0),
    can(v.role, "discussions.moderate") ? discussionsInbox({ onlyUnanswered: true, limit: 1 }) : Promise.resolve({ unansweredCount: 0 }),
  ]);
  const items: NavItem[] = [
    { href: "/admin", label: "نظرة عامة", icon: "gauge", exact: true },
    ...(can(v.role, "content.manage") ? [{ href: "/admin/content", label: "المحتوى", icon: "layers" as const }] : []),
    ...(can(v.role, "grading.review")
      ? [
          {
            href: "/admin/grading",
            label: "التصحيح",
            icon: "grading" as const,
            badge: pending,
          },
        ]
      : []),
    ...(can(v.role, "discussions.moderate")
      ? [
          {
            href: "/admin/discussions",
            label: "النقاش",
            icon: "discussions" as const,
            badge: inbox.unansweredCount,
          },
        ]
      : []),
    ...(can(v.role, "students.view")
      ? [
          {
            href: "/admin/students",
            label: "الطلاب",
            icon: "students" as const,
          },
        ]
      : []),
    ...(can(v.role, "staff.manage") ? [{ href: "/admin/team", label: "فريق الإدارة", icon: "team" as const }] : []),
    ...(can(v.role, "audit.view") ? [{ href: "/admin/audit", label: "سجل النشاط", icon: "audit" as const }] : []),
    ...(can(v.role, "settings.manage")
      ? [
          {
            href: "/admin/settings",
            label: "الإعدادات",
            icon: "settings" as const,
          },
        ]
      : []),
  ];
  return <SidebarNav items={items} />;
}

async function Account() {
  const v = await requireStaff();
  return (
    <UserMenu
      name={v.name}
      subtitle={ROLE_LABELS[v.role]}
      email={v.email}
      links={[
        {
          href: "/admin/security",
          label: "الأمان وكلمة المرور",
          icon: "shield",
        },
      ]}
    />
  );
}
