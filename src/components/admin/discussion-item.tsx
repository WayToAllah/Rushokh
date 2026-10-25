"use client";
import { Pin } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { hideCommentAction, pinCommentAction, staffReplyAction } from "@/server/actions/staff-work";

export function StaffReply({ lessonId, parentId }: { lessonId: number; parentId: number }) {
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2">
      <Textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="اكتب ردك على الطالب..." aria-label="الرد" maxLength={3000} />
      <Button
        size="sm"
        disabled={pending || !text.trim()}
        onClick={() =>
          start(async () => {
            const r = await staffReplyAction({ lessonId, parentId, body: text });
            if (!r.ok) return void toast.error(r.error);
            setText("");
            toast.success(r.message);
          })
        }
      >
        {pending && <Spinner />}
        إرسال الرد
      </Button>
    </div>
  );
}

export function ModerationButtons({ commentId, pinned }: { commentId: number; pinned?: boolean }) {
  const [pending, start] = useTransition();
  return (
    <span className="inline-flex items-center gap-1">
      {pinned !== undefined && (
        <Button
          variant="ghost"
          size="sm"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await pinCommentAction({ commentId, pinned: !pinned });
              if (r.ok) toast.success(r.message);
              else toast.error(r.error);
            })
          }
        >
          <Pin className="h-4 w-4" /> {pinned ? "إلغاء التثبيت" : "تثبيت"}
        </Button>
      )}
      <ConfirmButton
        title="حذف المشاركة"
        description="ستختفي المشاركة وردودها عن الطلاب، ويُسجَّل الحذف في سجل النشاط."
        confirmText="حذف"
        variant="danger-ghost"
        onConfirm={async () => {
          const r = await hideCommentAction({ commentId });
          if (!r.ok) toast.error(r.error);
        }}
      >
        حذف
      </ConfirmButton>
    </span>
  );
}
