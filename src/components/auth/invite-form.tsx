"use client";
import { ActionForm } from "@/components/ui/action-form";
import { useActionState } from "react";
import { Field, FormAlert, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { acceptInviteAction } from "@/server/actions/invite";
import { PasswordInput } from "./password-input";

export function InviteForm({ token, email, existing }: { token: string; email: string; existing: boolean }) {
  const [state, action] = useActionState(acceptInviteAction, null);
  const err = (k: string) => (state && !state.ok ? state.fieldErrors?.[k] : undefined);
  return (
    <ActionForm action={action} className="space-y-4" noValidate>
      {state && !state.ok && <FormAlert>{state.error}</FormAlert>}
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="mode" value={existing ? "existing" : "new"} />
      <p className="text-sm text-ink-soft">
        البريد:{" "}
        <bdi dir="ltr" className="font-semibold text-ink">
          {email}
        </bdi>
      </p>
      {!existing && (
        <>
          <Field label="الاسم الكامل" htmlFor="name" error={err("name")}>
            <Input id="name" name="name" autoComplete="name" required />
          </Field>
          <Field label="كلمة المرور" htmlFor="password" hint="10 أحرف على الأقل." error={err("password")}>
            <PasswordInput id="password" name="password" autoComplete="new-password" />
          </Field>
          <Field label="تأكيد كلمة المرور" htmlFor="confirm" error={err("confirm")}>
            <PasswordInput id="confirm" name="confirm" autoComplete="new-password" />
          </Field>
        </>
      )}
      <SubmitButton className="w-full" size="lg" pendingText="جارٍ الانضمام...">
        قبول الدعوة
      </SubmitButton>
    </ActionForm>
  );
}
