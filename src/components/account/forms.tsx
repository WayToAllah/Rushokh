"use client";
import { ActionForm } from "@/components/ui/action-form";
import { useActionState, useTransition } from "react";
import { toast } from "sonner";
import { PasswordInput } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/dialog";
import { Checkbox, Field, FormAlert, Input, Select } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  changeEmailAction,
  changePasswordAction,
  deleteAccountAction,
  revokeOtherSessionsAction,
  revokeSessionAction,
  updateProfileAction,
  type FormState,
} from "@/server/actions/account";

const err = (s: FormState, k: string) => (s && !s.ok ? s.fieldErrors?.[k] : undefined);
const Result = ({ state }: { state: FormState }) =>
  state ? <FormAlert tone={state.ok ? "success" : "danger"}>{state.ok ? state.message : state.error}</FormAlert> : null;

type Profile = {
  name: string;
  gender: "male" | "female" | null;
  phone: string | null;
  birthYear: number | null;
  city: string | null;
  emailNotifications: boolean | null;
};

export function ProfileForm({ profile }: { profile: Profile }) {
  const [state, action] = useActionState(updateProfileAction, null);
  return (
    <ActionForm action={action} className="space-y-4" noValidate>
      <Result state={state} />
      <Field label="الاسم الكامل" htmlFor="name" hint="يُكتب في الشهادات التي تصدر بعد التعديل." error={err(state, "name")}>
        <Input id="name" name="name" defaultValue={profile.name} required />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="النوع" htmlFor="gender" error={err(state, "gender")}>
          <Select id="gender" name="gender" defaultValue={profile.gender ?? ""} required>
            <option value="" disabled>
              اختر
            </option>
            <option value="male">ذكر</option>
            <option value="female">أنثى</option>
          </Select>
        </Field>
        <Field label="رقم الهاتف" htmlFor="phone" optional error={err(state, "phone")}>
          <Input id="phone" name="phone" type="tel" dir="ltr" className="text-start" defaultValue={profile.phone ?? ""} />
        </Field>
        <Field label="سنة الميلاد" htmlFor="birthYear" optional error={err(state, "birthYear")}>
          <Input id="birthYear" name="birthYear" type="number" inputMode="numeric" defaultValue={profile.birthYear ?? ""} />
        </Field>
        <Field label="المدينة" htmlFor="city" optional error={err(state, "city")}>
          <Input id="city" name="city" defaultValue={profile.city ?? ""} />
        </Field>
      </div>
      <Checkbox
        name="emailNotifications"
        defaultChecked={profile.emailNotifications ?? true}
        label="أرسل لي بريدًا عند الرد على مشاركاتي وعند صدور نتائج الاختبارات"
      />
      <SubmitButton pendingText="جارٍ الحفظ...">حفظ التغييرات</SubmitButton>
    </ActionForm>
  );
}

export function ChangePasswordForm() {
  const [state, action] = useActionState(changePasswordAction, null);
  return (
    <ActionForm action={action} className="space-y-4" noValidate key={state?.ok ? "done" : "form"}>
      <Result state={state} />
      <Field label="كلمة المرور الحالية" htmlFor="current" error={err(state, "current")}>
        <PasswordInput id="current" name="current" autoComplete="current-password" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="كلمة المرور الجديدة" htmlFor="password" error={err(state, "password")}>
          <PasswordInput id="password" name="password" autoComplete="new-password" />
        </Field>
        <Field label="تأكيدها" htmlFor="confirm" error={err(state, "confirm")}>
          <PasswordInput id="confirm" name="confirm" autoComplete="new-password" />
        </Field>
      </div>
      <SubmitButton pendingText="جارٍ الحفظ...">تغيير كلمة المرور</SubmitButton>
    </ActionForm>
  );
}

export function ChangeEmailForm({ current }: { current: string }) {
  const [state, action] = useActionState(changeEmailAction, null);
  return (
    <ActionForm action={action} className="space-y-4" noValidate>
      <Result state={state} />
      <p className="text-sm text-ink-soft">
        بريدك الحالي:{" "}
        <bdi dir="ltr" className="font-semibold text-ink">
          {current}
        </bdi>
      </p>
      <Field label="البريد الجديد" htmlFor="new-email" error={err(state, "email")}>
        <Input id="new-email" name="email" type="email" dir="ltr" className="text-start" autoComplete="email" />
      </Field>
      <SubmitButton variant="secondary" pendingText="جارٍ الإرسال...">
        أرسل رابط التأكيد
      </SubmitButton>
    </ActionForm>
  );
}

export function RevokeSessionButton({ sessionId }: { sessionId: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="danger-ghost"
      size="sm"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await revokeSessionAction({ sessionId });
          if (r.ok) toast.success("تم تسجيل الخروج من هذا الجهاز.");
          else toast.error(r.error);
        })
      }
    >
      {pending && <Spinner />}
      تسجيل الخروج منه
    </Button>
  );
}

export function RevokeOtherSessionsButton() {
  return (
    <ConfirmButton
      title="الخروج من الأجهزة الأخرى"
      description="سيُسجَّل خروجك من كل الأجهزة ما عدا هذا الجهاز."
      confirmText="تسجيل الخروج منها"
      onConfirm={async () => {
        const r = await revokeOtherSessionsAction();
        if (r.ok) toast.success("تم تسجيل الخروج من الأجهزة الأخرى.");
        else toast.error(r.error);
      }}
    >
      الخروج من كل الأجهزة الأخرى
    </ConfirmButton>
  );
}

export function DeleteAccountForm() {
  const [state, action] = useActionState(deleteAccountAction, null);
  return (
    <ActionForm action={action} className="space-y-4" noValidate>
      {state && !state.ok && <FormAlert>{state.error}</FormAlert>}
      <Field label="كلمة المرور" htmlFor="del-password" error={err(state, "password")}>
        <PasswordInput id="del-password" name="password" autoComplete="current-password" />
      </Field>
      <Field label="اكتب «حذف حسابي» للتأكيد" htmlFor="del-confirm" error={err(state, "confirm")}>
        <Input id="del-confirm" name="confirm" autoComplete="off" />
      </Field>
      <SubmitButton variant="danger" pendingText="جارٍ الحذف...">
        حذف حسابي نهائيًا
      </SubmitButton>
    </ActionForm>
  );
}
