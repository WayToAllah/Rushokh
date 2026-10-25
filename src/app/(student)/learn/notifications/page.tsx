import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { MarkAllRead } from "@/components/student/mark-all-read";
import { EmptyState } from "@/components/ui/empty";
import { PageHeader } from "@/components/ui/panel";
import { PageSkeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";
import { relativeTime } from "@/lib/format";
import { requireStudent } from "@/server/auth/session";
import { listNotifications } from "@/server/services/notifications";

export const metadata: Metadata = { title: "الإشعارات" };

export default function NotificationsRoute() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <List />
    </Suspense>
  );
}

async function List() {
  const v = await requireStudent("/learn/notifications");
  const items = await listNotifications(v.id);
  const unread = items.some((n) => !n.readAt);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="الإشعارات" actions={unread ? <MarkAllRead /> : null} />
      {items.length === 0 ? (
        <EmptyState title="لا توجد إشعارات">ستصلك هنا الردود على مشاركاتك، ونتائج الاختبارات المقالية، وإتمام المراحل.</EmptyState>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-lg)] border border-line bg-surface">
          {items.map((n) => {
            const body = (
              <div className={cn("flex gap-3 px-5 py-4", !n.readAt && "bg-brand-50/60")}>
                <span className={cn("mt-2 h-2 w-2 shrink-0 rounded-full", n.readAt ? "bg-transparent" : "bg-gold")} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className={cn("text-ink", !n.readAt && "font-semibold")}>{n.title}</p>
                  {n.body && <p className="text-sm text-ink-soft">{n.body}</p>}
                  <p className="mt-0.5 text-xs text-ink-faint">{relativeTime(n.createdAt)}</p>
                </div>
              </div>
            );
            return (
              <li key={n.id}>
                {n.href ? (
                  <Link href={n.href as "/"} className="block hover:bg-sunken/50">
                    {body}
                  </Link>
                ) : (
                  body
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
