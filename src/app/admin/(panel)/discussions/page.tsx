import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ModerationButtons, StaffReply } from "@/components/admin/discussion-item";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty";
import { PageHeader } from "@/components/ui/panel";
import { PageSkeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";
import { relativeTime } from "@/lib/format";
import { requireStaff } from "@/server/auth/session";
import { discussionsInbox } from "@/server/services/comments";

export const metadata: Metadata = { title: "النقاش" };

export default function DiscussionsPage({ searchParams }: PageProps<"/admin/discussions">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Inbox searchParams={searchParams} />
    </Suspense>
  );
}

async function Inbox({ searchParams }: { searchParams: PageProps<"/admin/discussions">["searchParams"] }) {
  await requireStaff("discussions.moderate");
  const sp = await searchParams;
  const all = sp.view === "all";
  const { items, unansweredCount } = await discussionsInbox({ onlyUnanswered: !all, limit: 60 });
  return (
    <div className="max-w-4xl">
      <PageHeader title="النقاش" description="أسئلة الطلاب ومشاركاتهم في الدروس. ردّك يصل الطالب إشعارًا وبريدًا." />
      <div className="mb-6 flex gap-1 border-b border-line">
        {[
          { href: "/admin/discussions", label: `بلا رد (${unansweredCount})`, on: !all },
          { href: "/admin/discussions?view=all", label: "كل المشاركات", on: all },
        ].map((t) => (
          <Link
            key={t.href}
            href={t.href as "/"}
            className={cn(
              "-mb-px border-b-2 px-4 py-2 text-sm font-medium",
              t.on ? "border-brand text-brand" : "border-transparent text-ink-soft hover:text-ink",
            )}
          >
            {t.label}
          </Link>
        ))}
      </div>
      {items.length === 0 ? (
        <EmptyState title={all ? "لا توجد مشاركات بعد" : "لا توجد أسئلة تنتظر الرد"} />
      ) : (
        <ul className="space-y-4">
          {items.map((c) => (
            <li key={c.id} className="rounded-[var(--radius-lg)] border border-line bg-surface p-5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                <span className="font-semibold text-ink">{c.authorName}</span>
                <span className="text-ink-faint">في</span>
                <Link href={`/admin/content/lessons/${c.lessonId}`} className="text-brand-600 hover:underline">
                  {c.lessonTitle}
                </Link>
                <span className="text-ink-faint">— {c.seriesTitle}</span>
                <span className="ms-auto text-xs text-ink-faint">{relativeTime(c.createdAt)}</span>
                {!c.answered && <Badge tone="warning">بلا رد</Badge>}
              </div>
              <p className="mt-2 whitespace-pre-wrap leading-7 text-ink">{c.body}</p>
              {c.replies.length > 0 && (
                <ul className="mt-3 space-y-2 border-s-2 border-line ps-4">
                  {c.replies.map((r, i) => (
                    <li key={i} className="text-sm">
                      <span className="font-semibold text-ink">{r.authorName}</span>
                      {r.authorRole !== "student" && (
                        <Badge tone="brand" className="ms-2">
                          فريق رسوخ
                        </Badge>
                      )}
                      <p className="whitespace-pre-wrap leading-7 text-ink-soft">{r.body}</p>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-4">
                <StaffReply lessonId={c.lessonId} parentId={c.id} />
              </div>
              <div className="mt-2 flex justify-end">
                <ModerationButtons commentId={c.id} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
