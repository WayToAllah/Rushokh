"use client";
import { Pin } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { relativeTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import { deleteCommentAction, postCommentAction } from "@/server/actions/learning";
import type { CommentView } from "@/server/services/comments";

export function CommentComposer({
  lessonId,
  parentId,
  onDone,
  autoFocus,
  placeholder,
}: {
  lessonId: number;
  parentId?: number;
  onDone?: () => void;
  autoFocus?: boolean;
  placeholder?: string;
}) {
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const ref = useRef<HTMLTextAreaElement>(null);
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return void ref.current?.focus();
        start(async () => {
          const r = await postCommentAction({ lessonId, body: text, parentId: parentId ?? null });
          if (!r.ok) return void toast.error(r.error);
          setText("");
          onDone?.();
        });
      }}
    >
      <Textarea
        ref={ref}
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={3000}
        rows={parentId ? 2 : 3}
        autoFocus={autoFocus}
        placeholder={placeholder ?? "اكتب سؤالك أو فائدة من الدرس..."}
        aria-label={parentId ? "ردك" : "مشاركتك"}
      />
      <div className="flex items-center justify-between gap-3">
        {!parentId && <p className="text-xs text-ink-faint">تظهر مشاركتك لطلاب الدرس وفريق المنصة.</p>}
        <div className="ms-auto flex gap-2">
          {onDone && parentId && (
            <Button variant="ghost" size="sm" onClick={onDone}>
              إلغاء
            </Button>
          )}
          <Button type="submit" size="sm" disabled={pending}>
            {pending && <Spinner />}
            {parentId ? "إرسال الرد" : "نشر"}
          </Button>
        </div>
      </div>
    </form>
  );
}

export function CommentThread({ c, lessonId, canModerate }: { c: CommentView; lessonId: number; canModerate: boolean }) {
  const [replying, setReplying] = useState(false);
  return (
    <li id={`c${c.id}`} className="scroll-mt-24 py-5">
      <CommentBody c={c} canModerate={canModerate} />
      <div className="ms-11 mt-2">
        {!replying && (
          <button type="button" className="text-sm font-medium text-brand-600 hover:underline" onClick={() => setReplying(true)}>
            رد
          </button>
        )}
        {c.replies.length > 0 && (
          <ul className="mt-3 space-y-4 border-s-2 border-line ps-4">
            {c.replies.map((r) => (
              <li key={r.id}>
                <CommentBody c={r} canModerate={canModerate} />
              </li>
            ))}
          </ul>
        )}
        {replying && (
          <div className="mt-3">
            <CommentComposer lessonId={lessonId} parentId={c.id} autoFocus onDone={() => setReplying(false)} placeholder="اكتب ردك..." />
          </div>
        )}
      </div>
    </li>
  );
}

function CommentBody({ c, canModerate }: { c: CommentView; canModerate: boolean }) {
  return (
    <div className="flex gap-3">
      <span
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
          c.authorIsStaff ? "bg-brand text-white" : "bg-sunken text-ink-soft",
        )}
      >
        {c.authorName.charAt(0)}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-sm font-semibold text-ink">{c.authorName}</span>
          {c.authorIsStaff && <Badge tone="brand">فريق رسوخ</Badge>}
          {c.pinned && (
            <Badge tone="gold">
              <Pin className="h-3 w-3" /> مثبّت
            </Badge>
          )}
          <time className="text-xs text-ink-faint" dateTime={new Date(c.createdAt).toISOString()}>
            {relativeTime(c.createdAt)}
          </time>
        </div>
        <p className="mt-1 whitespace-pre-wrap break-words text-[0.9375rem] leading-7 text-ink">{c.body}</p>
        {(c.mine || canModerate) && (
          <div className="mt-1">
            <ConfirmButton
              title="حذف المشاركة"
              description={c.replies.length ? "ستُحذف المشاركة والردود التي عليها." : "ستُحذف هذه المشاركة."}
              confirmText="حذف"
              variant="danger-ghost"
              onConfirm={async () => {
                const r = await deleteCommentAction({ commentId: c.id });
                if (!r.ok) toast.error(r.error);
              }}
            >
              حذف
            </ConfirmButton>
          </div>
        )}
      </div>
    </div>
  );
}
