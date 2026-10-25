"use client";
import { ArrowDown, ArrowUp, Archive, Eye, EyeOff, RotateCcw } from "lucide-react";
import { useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { archiveAction, moveAction, restoreAction, setStatusAction } from "@/server/actions/content";
import type { ActionResult } from "@/server/actions/run";

type Kind = "stage" | "series" | "lesson" | "book" | "test";

export function StatusBadge({ status }: { status: "draft" | "published" }) {
  return status === "published" ? <Badge tone="success">منشور</Badge> : <Badge tone="neutral">مسودة</Badge>;
}

function useAct() {
  const [pending, start] = useTransition();
  const act = (fn: () => Promise<ActionResult<unknown>>, ok?: string) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) toast.error(r.error);
      else if (r.message || ok) toast.success(r.message ?? ok!);
    });
  return { pending, act };
}

export function PublishToggle({ kind, id, status }: { kind: Kind; id: number; status: "draft" | "published" }) {
  const { pending, act } = useAct();
  const next = status === "published" ? "draft" : "published";
  return (
    <Button
      variant={status === "published" ? "secondary" : "primary"}
      size="sm"
      disabled={pending}
      onClick={() => act(() => setStatusAction({ kind, id, status: next }))}
    >
      {pending ? <Spinner /> : status === "published" ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      {status === "published" ? "إخفاء (مسودة)" : "نشر"}
    </Button>
  );
}

export function MoveButtons({ kind, id, first, last }: { kind: "stage" | "series" | "lesson" | "book" | "link"; id: number; first: boolean; last: boolean }) {
  const { pending, act } = useAct();
  return (
    <span className="inline-flex">
      <Button
        variant="ghost"
        size="icon"
        className="h-8 w-8"
        aria-label="تحريك لأعلى"
        disabled={pending || first}
        onClick={() => act(() => moveAction({ kind, id, dir: "up" }))}
      >
        <ArrowUp className="h-4 w-4" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="h-8 w-8"
        aria-label="تحريك لأسفل"
        disabled={pending || last}
        onClick={() => act(() => moveAction({ kind, id, dir: "down" }))}
      >
        <ArrowDown className="h-4 w-4" />
      </Button>
    </span>
  );
}

const ARCHIVE_TEXT: Record<Kind, string> = {
  stage: "ستختفي المرحلة وكل ما فيها عن الطلاب. الطلاب الموجودون فيها سينتقلون لأول مرحلة لم يتموها، وتبقى شهاداتهم كما هي.",
  series: "ستختفي السلسلة ودروسها وكتبها واختباراتها عن الطلاب، ويبقى تقدمهم محفوظًا.",
  lesson: "سيختفي الدرس واختباراته عن الطلاب، ويبقى تقدمهم محفوظًا.",
  book: "سيختفي الكتاب عن الطلاب، ويبقى تقدمهم محفوظًا.",
  test: "سيختفي الاختبار عن الطلاب، وتبقى محاولاتهم ونتائجهم محفوظة.",
};

export function ArchiveButton({
  kind,
  id,
  title,
  impact,
  redirectTo,
  children,
}: {
  kind: Kind;
  id: number;
  title: string;
  impact?: number;
  redirectTo?: string;
  children?: ReactNode;
}) {
  return (
    <ConfirmButton
      title={`أرشفة «${title}»`}
      description={
        <>
          <p>{ARCHIVE_TEXT[kind]}</p>
          {impact ? <p className="mt-2 font-semibold text-warning">لدى {impact} طالب نشاط مرتبط بهذا العنصر.</p> : null}
          <p className="mt-2">يمكنك استعادته لاحقًا من الأرشيف.</p>
        </>
      }
      confirmText="أرشفة"
      variant="danger-ghost"
      onConfirm={async () => {
        const r = await archiveAction({ kind, id, redirectTo });
        if (r && !r.ok) {
          toast.error(r.error);
          return false;
        }
        toast.success("تمت الأرشفة.");
      }}
    >
      <Archive className="h-4 w-4" /> {children ?? "أرشفة"}
    </ConfirmButton>
  );
}

export function RestoreButton({ kind, id }: { kind: Kind; id: number }) {
  const { pending, act } = useAct();
  return (
    <Button variant="secondary" size="sm" disabled={pending} onClick={() => act(() => restoreAction({ kind, id }), "تمت الاستعادة كمسودة.")}>
      {pending ? <Spinner /> : <RotateCcw className="h-4 w-4" />}
      استعادة
    </Button>
  );
}
