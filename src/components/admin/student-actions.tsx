"use client";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmButton, Dialog } from "@/components/ui/dialog";
import { Field, FormAlert, Select, Textarea } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import {
  markVerifiedAction,
  moveStudentAction,
  reactivateStudentAction,
  resendVerificationAdminAction,
  revokeStudentSessionsAction,
  sendPasswordResetAction,
  suspendStudentAction,
} from "@/server/actions/people";
import type { ActionResult } from "@/server/actions/run";

const done = (r: ActionResult<unknown>) => {
  if (r.ok) toast.success(r.message ?? "تم.");
  else toast.error(r.error);
  return r.ok;
};

export function StudentActions({
  userId,
  name,
  suspended,
  verified,
  stages,
  currentStageId,
}: {
  userId: string;
  name: string;
  suspended: boolean;
  verified: boolean;
  stages: { id: number; title: string }[];
  currentStageId: number | null;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <ConfirmButton
        title="إرسال رابط إعادة تعيين كلمة المرور"
        description={`سيصل ${name} بريد فيه رابط لاختيار كلمة مرور جديدة بنفسه، صالح 30 دقيقة. لن تطّلع أنت على كلمة المرور.`}
        confirmText="إرسال الرابط"
        confirmVariant="primary"
        onConfirm={async () => void done(await sendPasswordResetAction({ userId }))}
      >
        إرسال رابط كلمة مرور
      </ConfirmButton>
      {!verified && (
        <>
          <ConfirmButton
            title="إعادة إرسال رابط التأكيد"
            description="سيصل الطالب رابط جديد لتأكيد بريده."
            confirmText="إرسال"
            confirmVariant="primary"
            onConfirm={async () => void done(await resendVerificationAdminAction({ userId }))}
          >
            إعادة إرسال التأكيد
          </ConfirmButton>
          <ConfirmButton
            title="تأكيد البريد يدويًا"
            description="استخدم هذا فقط بعد التأكد بوسيلة أخرى (مكالمة مثلًا) أن البريد يخص الطالب فعلًا. يُسجَّل الإجراء باسمك في سجل النشاط."
            confirmText="تأكيد البريد"
            confirmVariant="primary"
            onConfirm={async () => void done(await markVerifiedAction({ userId }))}
          >
            تأكيد البريد يدويًا
          </ConfirmButton>
        </>
      )}
      <MoveStage userId={userId} stages={stages} currentStageId={currentStageId} />
      <ConfirmButton
        title="تسجيل الخروج من كل الأجهزة"
        description="سيحتاج الطالب لتسجيل الدخول من جديد على كل أجهزته."
        confirmText="تسجيل الخروج"
        onConfirm={async () => void done(await revokeStudentSessionsAction({ userId }))}
      >
        إنهاء الجلسات
      </ConfirmButton>
      {suspended ? (
        <ConfirmButton
          title="إعادة تفعيل الحساب"
          description="سيتمكن الطالب من الدخول ومتابعة دراسته."
          confirmText="إعادة التفعيل"
          confirmVariant="primary"
          onConfirm={async () => void done(await reactivateStudentAction({ userId }))}
        >
          إعادة التفعيل
        </ConfirmButton>
      ) : (
        <Suspend userId={userId} name={name} />
      )}
    </div>
  );
}

function Suspend({ userId, name }: { userId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title={`إيقاف حساب ${name}`}
      size="sm"
      trigger={
        <Button variant="danger-ghost" size="sm">
          إيقاف الحساب
        </Button>
      }
    >
      <p className="mb-4 text-sm leading-7 text-ink-soft">لن يستطيع الطالب الدخول، ويُسجَّل خروجه فورًا من كل الأجهزة. يبقى تقدمه محفوظًا.</p>
      <Field label="السبب (يظهر في سجل النشاط)" htmlFor="reason" optional>
        <Textarea id="reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="ghost" onClick={() => setOpen(false)}>
          إلغاء
        </Button>
        <Button
          variant="danger"
          disabled={pending}
          onClick={() => start(async () => void (done(await suspendStudentAction({ userId, reason })) && setOpen(false)))}
        >
          {pending && <Spinner />}
          إيقاف
        </Button>
      </div>
    </Dialog>
  );
}

function MoveStage({ userId, stages, currentStageId }: { userId: string; stages: { id: number; title: string }[]; currentStageId: number | null }) {
  const [open, setOpen] = useState(false);
  const [stageId, setStageId] = useState(String(currentStageId ?? ""));
  const [needsReset, setNeedsReset] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const submit = (reset: boolean) =>
    start(async () => {
      const r = await moveStudentAction({ userId, stageId: Number(stageId), reset });
      if (!r.ok && r.fieldErrors?.needsReset) return setNeedsReset(r.error);
      if (done(r)) {
        setOpen(false);
        setNeedsReset(null);
      }
    });
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => (setOpen(o), setNeedsReset(null))}
      title="نقل الطالب لمرحلة"
      size="sm"
      trigger={
        <Button variant="secondary" size="sm">
          نقل لمرحلة
        </Button>
      }
    >
      <Field label="المرحلة" htmlFor="move-stage">
        <Select id="move-stage" value={stageId} onChange={(e) => (setStageId(e.target.value), setNeedsReset(null))}>
          {stages.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </Select>
      </Field>
      {needsReset && (
        <div className="mt-4">
          <FormAlert>{needsReset}</FormAlert>
        </div>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="ghost" onClick={() => setOpen(false)}>
          إلغاء
        </Button>
        {needsReset ? (
          <Button variant="danger" disabled={pending} onClick={() => submit(true)}>
            {pending && <Spinner />}
            مسح تقدمه ونقله
          </Button>
        ) : (
          <Button disabled={pending || !stageId || Number(stageId) === currentStageId} onClick={() => submit(false)}>
            {pending && <Spinner />}
            نقل
          </Button>
        )}
      </div>
    </Dialog>
  );
}
