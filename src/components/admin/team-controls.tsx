"use client";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmButton, Dialog } from "@/components/ui/dialog";
import { Field, FormAlert, Input, Select } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { changeStaffRoleAction, inviteStaffAction, resetStaffTwoFactorAction, revokeInviteAction } from "@/server/actions/people";

const LABELS: Record<string, string> = { grader: "مصحح", editor: "محرر محتوى", admin: "مدير", owner: "مالك المنصة" };
const DESCRIPTIONS: Record<string, string> = {
  grader: "يصحح الاختبارات المقالية ويرد على النقاش.",
  editor: "يدير المحتوى والاختبارات، ويصحح ويرد على النقاش.",
  admin: "كل ما سبق، مع الطلاب والفريق والتقارير والإعدادات.",
  owner: "كل الصلاحيات، بما فيها إدارة المديرين.",
};

export function InviteButton({ roles }: { roles: string[] }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState(roles[0] ?? "grader");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen} title="دعوة عضو للفريق" trigger={<Button>دعوة عضو</Button>}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await inviteStaffAction({ email, role });
            if (!r.ok) return setError(r.error);
            toast.success(r.message);
            setOpen(false);
            setEmail("");
            setError(null);
          });
        }}
      >
        {error && <FormAlert>{error}</FormAlert>}
        <p className="text-sm text-ink-soft">يصل المدعو رابط ليختار كلمة مروره بنفسه. لا يطّلع أحد على كلمة مرور أحد.</p>
        <Field label="البريد الإلكتروني" htmlFor="inv-email">
          <Input id="inv-email" type="email" dir="ltr" className="text-start" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Field>
        <Field label="الدور" htmlFor="inv-role" hint={DESCRIPTIONS[role]}>
          <Select id="inv-role" value={role} onChange={(e) => setRole(e.target.value)}>
            {roles.map((r) => (
              <option key={r} value={r}>
                {LABELS[r]}
              </option>
            ))}
          </Select>
        </Field>
        <Button type="submit" disabled={pending || !email}>
          {pending && <Spinner />}
          إرسال الدعوة
        </Button>
      </form>
    </Dialog>
  );
}

export function RoleSelect({ userId, role, roles }: { userId: string; role: string; roles: string[] }) {
  const [pending, start] = useTransition();
  return (
    <Select
      aria-label="الدور"
      className="h-9 w-40 text-sm"
      value={role}
      disabled={pending}
      onChange={(e) =>
        start(async () => {
          const r = await changeStaffRoleAction({ userId, role: e.target.value });
          if (r.ok) toast.success(r.message);
          else toast.error(r.error);
        })
      }
    >
      {[...new Set([role, ...roles])].map((r) => (
        <option key={r} value={r}>
          {LABELS[r]}
        </option>
      ))}
    </Select>
  );
}

export function RemoveMemberButton({ userId, name }: { userId: string; name: string }) {
  return (
    <ConfirmButton
      title={`إزالة ${name} من الفريق`}
      description="سيفقد صلاحيات الإدارة فورًا ويُسجَّل خروجه، ويبقى حسابه كحساب طالب."
      confirmText="إزالة"
      variant="danger-ghost"
      onConfirm={async () => {
        const r = await changeStaffRoleAction({ userId, role: "student" });
        if (!r.ok) toast.error(r.error);
        else toast.success(r.message);
      }}
    >
      إزالة
    </ConfirmButton>
  );
}

export function ResetTwoFactorButton({ userId, name }: { userId: string; name: string }) {
  return (
    <ConfirmButton
      title={`إعادة ضبط التحقق بخطوتين لـ${name}`}
      description="استخدمها فقط إذا فقد العضو هاتفه ورموز الاسترداد، بعد التأكد من هويته بوسيلة أخرى. سيُسجَّل خروجه، ويُطلب منه تفعيل التحقق من جديد عند دخوله."
      confirmText="إعادة الضبط"
      variant="ghost"
      onConfirm={async () => {
        const r = await resetStaffTwoFactorAction({ userId });
        if (!r.ok) toast.error(r.error);
        else toast.success(r.message);
      }}
    >
      إعادة ضبط التحقق
    </ConfirmButton>
  );
}

export function RevokeInviteButton({ inviteId }: { inviteId: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await revokeInviteAction({ inviteId });
          if (r.ok) toast.success(r.message);
          else toast.error(r.error);
        })
      }
    >
      إلغاء الدعوة
    </Button>
  );
}
