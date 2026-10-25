"use client";
import { ActionForm } from "@/components/ui/action-form";
import Link from "next/link";
import { useActionState, useState } from "react";
import { Checkbox, Field, FormAlert, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  forgotPasswordAction,
  loginAction,
  registerAction,
  resendVerificationAction,
  resetPasswordAction,
  verifyTwoFactorAction,
  type AuthFormState,
} from "@/server/actions/auth";
import { PasswordInput } from "./password-input";
import { Turnstile } from "./turnstile";

const err = (s: AuthFormState, k: string) => (s && !s.ok ? s.fieldErrors?.[k] : undefined);
const aria = (s: AuthFormState, k: string) => (err(s, k) ? { "aria-invalid": true, "aria-describedby": `${k}-error` } : {});

export function LoginForm({ next, notice }: { next?: string; notice?: string }) {
  const [state, action] = useActionState(loginAction, null);
  return (
    <ActionForm action={action} className="space-y-4" noValidate>
      {notice && !state && <FormAlert tone="success">{notice}</FormAlert>}
      {state && !state.ok && <FormAlert>{state.error}</FormAlert>}
      <input type="hidden" name="next" value={next ?? ""} />
      <Field label="البريد الإلكتروني" htmlFor="email" error={err(state, "email")}>
        <Input id="email" name="email" type="email" autoComplete="email" dir="ltr" className="text-start" required autoFocus {...aria(state, "email")} />
      </Field>
      <Field label="كلمة المرور" htmlFor="password" error={err(state, "password")}>
        <PasswordInput id="password" name="password" autoComplete="current-password" required {...aria(state, "password")} />
      </Field>
      <div className="flex items-center justify-between gap-3">
        <Checkbox name="remember" defaultChecked label="تذكرني على هذا الجهاز" />
        <Link href="/forgot-password" className="text-sm font-medium text-brand-600 hover:underline">
          نسيت كلمة المرور؟
        </Link>
      </div>
      <SubmitButton className="w-full" size="lg" pendingText="جارٍ الدخول...">
        تسجيل الدخول
      </SubmitButton>
    </ActionForm>
  );
}

export function TwoFactorForm({ next }: { next?: string }) {
  const [state, action] = useActionState(verifyTwoFactorAction, null);
  const [mode, setMode] = useState<"totp" | "backup">("totp");
  return (
    <ActionForm action={action} className="space-y-4" noValidate>
      {state && !state.ok && <FormAlert>{state.error}</FormAlert>}
      <input type="hidden" name="next" value={next ?? ""} />
      <input type="hidden" name="mode" value={mode} />
      <Field
        label={mode === "totp" ? "الرمز من تطبيق المصادقة" : "رمز الاسترداد"}
        htmlFor="code"
        hint={mode === "totp" ? "6 أرقام تتغير كل 30 ثانية." : "أحد رموز الاسترداد التي حفظتها عند تفعيل التحقق بخطوتين."}
        error={err(state, "code")}
      >
        <Input
          id="code"
          name="code"
          dir="ltr"
          autoComplete="one-time-code"
          inputMode={mode === "totp" ? "numeric" : "text"}
          className="text-center text-lg tracking-[0.35em]"
          maxLength={mode === "totp" ? 6 : 20}
          autoFocus
          required
        />
      </Field>
      <Checkbox name="trust" label="لا تطلب الرمز على هذا الجهاز لمدة 30 يومًا" />
      <SubmitButton className="w-full" size="lg" pendingText="جارٍ التحقق...">
        تحقق
      </SubmitButton>
      <button type="button" className="w-full text-sm text-brand-600 hover:underline" onClick={() => setMode((m) => (m === "totp" ? "backup" : "totp"))}>
        {mode === "totp" ? "لا أستطيع الوصول إلى التطبيق؟ استخدم رمز استرداد" : "العودة إلى رمز التطبيق"}
      </button>
    </ActionForm>
  );
}

export function RegisterForm({ turnstileSiteKey }: { turnstileSiteKey?: string }) {
  const [state, action] = useActionState(registerAction, null);
  return (
    <ActionForm action={action} className="space-y-4" noValidate>
      {state && !state.ok && <FormAlert>{state.error}</FormAlert>}
      <Field label="الاسم الكامل" htmlFor="name" hint="كما تحب أن يُكتب في شهادتك." error={err(state, "name")}>
        <Input id="name" name="name" autoComplete="name" required {...aria(state, "name")} />
      </Field>
      <Field label="البريد الإلكتروني" htmlFor="email" error={err(state, "email")}>
        <Input id="email" name="email" type="email" autoComplete="email" dir="ltr" className="text-start" required {...aria(state, "email")} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="النوع" htmlFor="gender" error={err(state, "gender")}>
          <Select id="gender" name="gender" defaultValue="" required {...aria(state, "gender")}>
            <option value="" disabled>
              اختر
            </option>
            <option value="male">ذكر</option>
            <option value="female">أنثى</option>
          </Select>
        </Field>
        <Field label="رقم الهاتف" htmlFor="phone" optional error={err(state, "phone")}>
          <Input id="phone" name="phone" type="tel" autoComplete="tel" dir="ltr" className="text-start" {...aria(state, "phone")} />
        </Field>
      </div>
      <Field label="كلمة المرور" htmlFor="password" hint="8 أحرف على الأقل." error={err(state, "password")}>
        <PasswordInput id="password" name="password" autoComplete="new-password" required {...aria(state, "password")} />
      </Field>
      <Field label="تأكيد كلمة المرور" htmlFor="confirm" error={err(state, "confirm")}>
        <PasswordInput id="confirm" name="confirm" autoComplete="new-password" required {...aria(state, "confirm")} />
      </Field>
      <div>
        <Checkbox
          name="consent"
          required
          label={
            <>
              أوافق على{" "}
              <Link href="/privacy" target="_blank" className="font-medium text-brand-600 underline">
                سياسة الخصوصية
              </Link>{" "}
              و
              <Link href="/terms" target="_blank" className="font-medium text-brand-600 underline">
                شروط الاستخدام
              </Link>
            </>
          }
        />
        {err(state, "consent") && <p className="mt-1 text-[0.8125rem] text-danger">{err(state, "consent")}</p>}
      </div>
      <Turnstile siteKey={turnstileSiteKey} action="register" />
      <SubmitButton className="w-full" size="lg" pendingText="جارٍ إنشاء الحساب...">
        إنشاء الحساب
      </SubmitButton>
    </ActionForm>
  );
}

export function ResendVerificationForm({ email }: { email: string }) {
  const [state, action] = useActionState(resendVerificationAction, null);
  return (
    <ActionForm action={action} className="space-y-3">
      {state && <FormAlert tone={state.ok ? "success" : "danger"}>{state.ok ? state.message : state.error}</FormAlert>}
      <input type="hidden" name="email" value={email} />
      <SubmitButton variant="secondary" className="w-full" pendingText="جارٍ الإرسال...">
        أرسل الرابط مرة أخرى
      </SubmitButton>
    </ActionForm>
  );
}

export function ResendVerificationByEmailForm() {
  const [state, action] = useActionState(resendVerificationAction, null);
  return (
    <ActionForm action={action} className="space-y-3" noValidate>
      {state && <FormAlert tone={state.ok ? "success" : "danger"}>{state.ok ? state.message : state.error}</FormAlert>}
      <Field label="البريد الإلكتروني" htmlFor="email">
        <Input id="email" name="email" type="email" dir="ltr" className="text-start" required />
      </Field>
      <SubmitButton className="w-full" pendingText="جارٍ الإرسال...">
        أرسل رابط تأكيد جديد
      </SubmitButton>
    </ActionForm>
  );
}

export function ForgotPasswordForm({ turnstileSiteKey }: { turnstileSiteKey?: string }) {
  const [state, action] = useActionState(forgotPasswordAction, null);
  if (state?.ok) return <FormAlert tone="success">{state.message}</FormAlert>;
  return (
    <ActionForm action={action} className="space-y-4" noValidate>
      {state && !state.ok && <FormAlert>{state.error}</FormAlert>}
      <Field label="البريد الإلكتروني" htmlFor="email" error={err(state, "email")}>
        <Input id="email" name="email" type="email" autoComplete="email" dir="ltr" className="text-start" required autoFocus {...aria(state, "email")} />
      </Field>
      <Turnstile siteKey={turnstileSiteKey} action="forgot-password" />
      <SubmitButton className="w-full" size="lg" pendingText="جارٍ الإرسال...">
        أرسل رابط إعادة التعيين
      </SubmitButton>
    </ActionForm>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action] = useActionState(resetPasswordAction, null);
  return (
    <ActionForm action={action} className="space-y-4" noValidate>
      {state && !state.ok && (
        <FormAlert>
          {state.error}{" "}
          {!state.fieldErrors && (
            <Link href="/forgot-password" className="font-semibold underline">
              اطلب رابطًا جديدًا
            </Link>
          )}
        </FormAlert>
      )}
      <input type="hidden" name="token" value={token} />
      <Field label="كلمة المرور الجديدة" htmlFor="password" hint="8 أحرف على الأقل." error={err(state, "password")}>
        <PasswordInput id="password" name="password" autoComplete="new-password" required autoFocus {...aria(state, "password")} />
      </Field>
      <Field label="تأكيد كلمة المرور" htmlFor="confirm" error={err(state, "confirm")}>
        <PasswordInput id="confirm" name="confirm" autoComplete="new-password" required {...aria(state, "confirm")} />
      </Field>
      <SubmitButton className="w-full" size="lg" pendingText="جارٍ الحفظ...">
        حفظ كلمة المرور
      </SubmitButton>
      <p className="text-center text-xs text-ink-faint">سيتم تسجيل خروجك من جميع الأجهزة الأخرى.</p>
    </ActionForm>
  );
}
