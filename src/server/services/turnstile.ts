import "server-only";
import { env } from "@/server/env";
import { UserError } from "@/server/errors";

/** Verifies the Cloudflare Turnstile token from the form. If not configured (development) the check passes */
export async function verifyTurnstile(token: FormDataEntryValue | null, ip: string, action: string) {
  if (!env.TURNSTILE_SECRET_KEY) return;
  if (typeof token !== "string" || !token) throw new UserError("أكمل التحقق من أنك لست برنامجًا آليًا.");
  const body = new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: token });
  if (ip !== "local") body.set("remoteip", ip);
  let data: { success?: boolean; action?: string };
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body, signal: AbortSignal.timeout(8000) });
    data = await res.json();
  } catch {
    throw new UserError("تعذّر التحقق الآن. أعد المحاولة بعد لحظات.");
  }
  if (!data.success || (data.action && data.action !== action)) throw new UserError("تعذّر التحقق من أنك لست برنامجًا آليًا. أعد المحاولة.");
}
