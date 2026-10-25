"use client";
import QRCode from "qrcode";
import { useEffect, useState, useTransition } from "react";
import { PasswordInput } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { beginTwoFactorAction, confirmTwoFactorAction } from "@/server/actions/two-factor";

/** Enabling two-step verification in three clear steps: password ← scan the code ← the first code from the app */
export function TwoFactorSetup({ onDoneHref = "/admin" }: { onDoneHref?: string }) {
  const [step, setStep] = useState<"password" | "scan">("password");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [data, setData] = useState<{ totpURI: string; backupCodes: string[] } | null>(null);
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    if (data) QRCode.toString(data.totpURI, { type: "svg", margin: 1, width: 200, color: { dark: "#0e332f", light: "#ffffff" } }).then(setQr);
  }, [data]);

  const secret = data ? new URL(data.totpURI).searchParams.get("secret") : null;

  if (step === "password")
    return (
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await beginTwoFactorAction({ password });
            if (!r.ok) return setError(r.error);
            setError(null);
            setData(r.data);
            setStep("scan");
          });
        }}
      >
        {error && <FormAlert>{error}</FormAlert>}
        <p className="text-sm leading-7 text-ink-soft">
          ستحتاج تطبيق مصادقة على هاتفك، مثل Google Authenticator أو Microsoft Authenticator. ابدأ بتأكيد كلمة مرورك.
        </p>
        <Field label="كلمة المرور" htmlFor="pw">
          <PasswordInput id="pw" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        </Field>
        <Button type="submit" disabled={pending || !password}>
          {pending && <Spinner />}
          متابعة
        </Button>
      </form>
    );

  if (step === "scan" && data)
    return (
      <div className="space-y-6">
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          <div
            className="h-[200px] w-[200px] shrink-0 rounded-md border border-line bg-white p-1"
            dangerouslySetInnerHTML={qr ? { __html: qr } : undefined}
            aria-label="رمز QR لإضافة الحساب إلى تطبيق المصادقة"
            role="img"
          />
          <div className="text-sm leading-7 text-ink-soft">
            <p>افتح التطبيق، واختر إضافة حساب، ثم امسح الرمز.</p>
            <p className="mt-2">لا تستطيع المسح؟ أدخل هذا المفتاح يدويًا:</p>
            <code dir="ltr" className="mt-1 block break-all rounded bg-sunken px-2 py-1 text-xs text-ink">
              {secret}
            </code>
          </div>
        </div>
        <div className="rounded-[var(--radius-md)] border border-warning/30 bg-warning-100 p-4">
          <p className="text-sm font-semibold text-warning">رموز الاسترداد: احفظها الآن في مكان آمن</p>
          <p className="mt-1 text-xs text-warning">إن فقدت هاتفك تدخل بأحدها. كل رمز يُستخدم مرة واحدة، ولن تظهر مرة أخرى.</p>
          <ul dir="ltr" className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 whitespace-nowrap font-mono text-sm text-ink sm:grid-cols-3">
            {data.backupCodes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              // On success the action takes us to the next page directly
              const r = await confirmTwoFactorAction({ code, next: onDoneHref });
              if (r && !r.ok) setError(r.error);
            });
          }}
        >
          {error && <FormAlert>{error}</FormAlert>}
          <Field label="اكتب الرمز الظاهر في التطبيق" htmlFor="code">
            <Input
              id="code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              inputMode="numeric"
              dir="ltr"
              maxLength={6}
              className="max-w-48 text-center text-lg tracking-[0.35em]"
              autoComplete="one-time-code"
            />
          </Field>
          <Button type="submit" disabled={pending || code.length !== 6}>
            {pending && <Spinner />}
            تفعيل
          </Button>
        </form>
      </div>
    );

  return null;
}
