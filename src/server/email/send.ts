import "server-only";
import { render } from "@react-email/render";
import { Resend } from "resend";
import { db } from "@/server/db";
import { emailLog } from "@/server/db/schema";
import { env, isProd } from "@/server/env";
import { templates, type TemplateName } from "./templates";

const resend = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;

type Args<T extends TemplateName> = Parameters<(typeof templates)[T]>[0];

/**
 * Sends a templated email. Every email is recorded in email_log.
 * Without RESEND_API_KEY (development/tests), the email isn't sent and its body is stored in the log so tests can read it.
 * Throws an error if sending fails, so the caller decides (for example: we tell the student to try again).
 */
export async function sendEmail<T extends TemplateName>(to: string, template: T, args: Args<T>): Promise<void> {
  const build = templates[template] as (a: Args<T>) => { subject: string; element: React.ReactElement };
  const { subject, element } = build(args);
  const [html, text] = await Promise.all([render(element), render(element, { plainText: true })]);

  if (env.EMAIL_ALLOWLIST && !allowed(to, env.EMAIL_ALLOWLIST)) {
    await db.insert(emailLog).values({ to, template, subject, status: "suppressed" });
    return;
  }

  if (!resend) {
    // The body is stored in development and browser tests only (production without Resend isn't allowed outside tests)
    await db.insert(emailLog).values({ to, template, subject, status: "logged", devBody: isProd && process.env.E2E !== "1" ? null : text });
    if (env.NODE_ENV === "development") console.info(`✉️  [${template}] → ${to}\n${text}\n`);
    return;
  }

  const { data, error } = await resend.emails.send({
    from: env.EMAIL_FROM,
    to,
    subject,
    html,
    text,
    replyTo: env.EMAIL_REPLY_TO,
  });
  if (error) {
    await db.insert(emailLog).values({ to, template, subject, status: "failed", error: error.message });
    throw new Error(`Email delivery failed: ${error.message}`);
  }
  await db.insert(emailLog).values({ to, template, subject, status: "sent", providerId: data?.id ?? null });
}

function allowed(to: string, list: string[]) {
  const addr = to.trim().toLowerCase();
  return list.some((x) => (x.startsWith("@") ? addr.endsWith(x) : addr === x));
}

/** For non-essential emails (notifications): a failure is logged and doesn't stop the operation */
export async function sendEmailQuietly<T extends TemplateName>(to: string, template: T, args: Args<T>): Promise<void> {
  try {
    await sendEmail(to, template, args);
  } catch (err) {
    console.error(`[email] ${template} → ${to} failed:`, err);
  }
}
