"use client";
import { toast } from "sonner";
import { ConfirmButton } from "@/components/ui/dialog";
import { unlinkSubjectAction } from "@/server/actions/content";

export function UnlinkSubjectButton({ linkId, title }: { linkId: number; title: string }) {
  return (
    <ConfirmButton
      title={`إزالة «${title}» من المرحلة`}
      description="سيُزال القسم من هذه المرحلة فقط، ويبقى متاحًا لإضافته لاحقًا."
      confirmText="إزالة"
      variant="danger-ghost"
      onConfirm={async () => {
        const r = await unlinkSubjectAction({ linkId });
        if (!r.ok) {
          toast.error(r.error);
          return false;
        }
      }}
    >
      إزالة
    </ConfirmButton>
  );
}
