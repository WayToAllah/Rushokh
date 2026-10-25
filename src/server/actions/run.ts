import "server-only";
import { z } from "zod";
import { AuthError } from "@/server/auth/session";
import { UserError } from "@/server/errors";

/**
 * The unified result of every action. The UI never receives a raw server error message:
 * either an Arabic message we wrote (UserError / validation errors), or a generic message, and the details stay in the server log.
 */
export type ActionResult<T = undefined> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export { UserError };

export function fieldErrorsOf(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join(".") || "_";
    out[key] ??= issue.message;
  }
  return out;
}

/** Parses the input with zod, runs the action, and turns any error into a unified result */
export async function run<S extends z.ZodType, T>(
  schema: S,
  input: unknown,
  fn: (data: z.infer<S>) => Promise<T | { data: T; message: string }>,
): Promise<ActionResult<T>> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "راجع الحقول المظللة.", fieldErrors: fieldErrorsOf(parsed.error) };
  }
  try {
    const out = await fn(parsed.data);
    if (out && typeof out === "object" && "message" in out && "data" in out) {
      return { ok: true, data: out.data as T, message: (out as { message: string }).message };
    }
    return { ok: true, data: out as T };
  } catch (err) {
    return toFailure(err);
  }
}

export function toFailure(err: unknown): { ok: false; error: string; fieldErrors?: Record<string, string> } {
  if (err instanceof UserError) return { ok: false, error: err.message, fieldErrors: err.fieldErrors };
  if (err instanceof AuthError) return { ok: false, error: err.message };
  // redirect() and notFound() in Next work by throwing errors that must reach the framework
  if (err && typeof err === "object" && "digest" in err && typeof (err as { digest: unknown }).digest === "string") {
    const digest = (err as { digest: string }).digest;
    if (digest.startsWith("NEXT_REDIRECT") || digest.startsWith("NEXT_HTTP_ERROR_FALLBACK")) throw err;
  }
  console.error("[action] unexpected error:", err);
  return { ok: false, error: "حدث خطأ غير متوقع. حاول مرة أخرى، وإن تكرر فأبلغ إدارة المنصة." };
}
