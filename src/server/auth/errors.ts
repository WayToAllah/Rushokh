import { isAPIError } from "better-auth/api";

/** Turns Better Auth errors into clear Arabic messages. Unknown messages never reach the user */
const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
  INVALID_EMAIL: "البريد الإلكتروني غير صحيح.",
  INVALID_PASSWORD: "كلمة المرور غير صحيحة.",
  EMAIL_NOT_VERIFIED: "لم تؤكد بريدك بعد. أرسلنا لك رابط تأكيد جديدًا، افتحه ثم سجّل الدخول.",
  PASSWORD_TOO_SHORT: "كلمة المرور يجب أن تكون 8 أحرف على الأقل.",
  PASSWORD_TOO_LONG: "كلمة المرور طويلة جدًا.",
  INVALID_TOKEN: "الرابط غير صالح أو انتهت مدته. اطلب رابطًا جديدًا.",
  TOKEN_EXPIRED: "انتهت مدة الرابط. اطلب رابطًا جديدًا.",
  ACCOUNT_SUSPENDED: "تم إيقاف هذا الحساب. للاستفسار تواصل مع إدارة المنصة.",
  INVALID_TWO_FACTOR_AUTHENTICATION: "الرمز غير صحيح.",
  INVALID_CODE: "الرمز غير صحيح.",
  INVALID_BACKUP_CODE: "رمز الاسترداد غير صحيح أو مستخدم من قبل.",
  OTP_HAS_EXPIRED: "انتهت مدة الرمز، أعد المحاولة.",
  TOO_MANY_ATTEMPTS: "محاولات كثيرة. انتظر قليلًا ثم أعد المحاولة.",
  CREDENTIAL_ACCOUNT_NOT_FOUND: "لا توجد كلمة مرور مرتبطة بهذا الحساب.",
  SESSION_EXPIRED: "انتهت جلستك. سجّل الدخول من جديد.",
  MISSING_RESPONSE: "أكمل التحقق من أنك لست برنامجًا آليًا.",
  VERIFICATION_FAILED: "تعذّر التحقق من أنك لست برنامجًا آليًا. أعد المحاولة.",
};

export function authErrorMessage(err: unknown, fallback = "تعذّر إتمام العملية. حاول مرة أخرى."): { code: string | null; message: string } {
  if (isAPIError(err)) {
    const body = (err.body ?? {}) as { code?: string; message?: string };
    const code = body.code ?? null;
    if (err.statusCode === 429 || err.status === "TOO_MANY_REQUESTS")
      return { code: "RATE_LIMITED", message: "محاولات كثيرة في وقت قصير. انتظر بضع دقائق ثم أعد المحاولة." };
    if (code && MESSAGES[code]) return { code, message: MESSAGES[code] };
    // Our own messages written in Arabic (for example from the session-creation hook)
    if (body.message && /[؀-ۿ]/.test(body.message)) return { code, message: body.message };
    console.warn("[auth] unmapped error:", err.statusCode, code, body.message);
    return { code, message: fallback };
  }
  console.error("[auth] unexpected error:", err);
  return { code: null, message: fallback };
}

/** Allows only an internal return path (prevents redirecting the user to an external site after login) */
export function safeNext(next: unknown, fallback = "/learn"): string {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
