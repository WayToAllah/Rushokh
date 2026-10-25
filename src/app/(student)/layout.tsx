import { Bell } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Brand } from "@/components/brand";
import { NavLinks } from "@/components/shell/nav-link";
import { UserMenu } from "@/components/shell/user-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { requireStudent } from "@/server/auth/session";
import { unreadCount } from "@/server/services/notifications";

const NAV = [
  { href: "/learn", label: "رحلتي", exact: true },
  { href: "/learn/curriculum", label: "المنهج" },
  { href: "/learn/certificates", label: "شهاداتي" },
];

export default function StudentLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b border-line bg-paper/90 backdrop-blur supports-[backdrop-filter]:bg-paper/75">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
          <Brand href="/learn" subtitle={false} />
          <nav aria-label="التنقل الرئيسي" className="hidden items-center gap-1 md:flex">
            <NavLinks
              items={NAV}
              className="rounded-md px-3 py-1.5 text-sm font-medium text-ink-soft hover:bg-sunken hover:text-ink"
              activeClassName="bg-brand-50 text-brand"
            />
          </nav>
          <div className="ms-auto flex items-center gap-1">
            <Suspense fallback={<Skeleton className="h-9 w-40 rounded-full" />}>
              <Account />
            </Suspense>
          </div>
        </div>
        <nav aria-label="التنقل الرئيسي" className="flex gap-1 overflow-x-auto px-3 pb-2 md:hidden">
          <NavLinks items={NAV} className="shrink-0 rounded-full px-3.5 py-1 text-sm text-ink-soft" activeClassName="bg-brand text-white" />
        </nav>
      </header>
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        {children}
      </main>
      <footer className="border-t border-line py-6 text-center text-xs text-ink-faint">
        <Link href="/privacy" className="hover:underline">
          سياسة الخصوصية
        </Link>
        <span className="mx-2">|</span>
        <Link href="/terms" className="hover:underline">
          شروط الاستخدام
        </Link>
      </footer>
    </div>
  );
}

async function Account() {
  const v = await requireStudent();
  const unread = await unreadCount(v.id);
  return (
    <>
      <Link
        href="/learn/notifications"
        className="relative flex h-10 w-10 items-center justify-center rounded-full text-ink-soft hover:bg-sunken hover:text-ink"
        aria-label={unread ? `الإشعارات، ${unread} غير مقروءة` : "الإشعارات"}
      >
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute end-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </Link>
      <UserMenu
        name={v.name}
        email={v.email}
        links={[
          { href: "/account", label: "حسابي", icon: "user" },
          { href: "/account/security", label: "الأمان والأجهزة", icon: "shield" },
        ]}
      />
    </>
  );
}
