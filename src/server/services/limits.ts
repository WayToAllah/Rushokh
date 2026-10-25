import "server-only";
import { sql } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/server/db";
import { UserError } from "@/server/errors";

/**
 * Request limits for actions (login, signup, comments, attempts...). Stored in the database, so they don't reset when the server restarts,
 * and they're atomic (a single query), so simultaneous requests can't bypass them.
 *
 * Important: Better Auth's own limits only apply to direct requests to /api/auth, not to calls from inside
 * Server Actions, so every account action here sets its limits explicitly.
 */

function waitMessage(prefix: string, resetAtMs: number) {
  const minutes = Math.max(1, Math.ceil((resetAtMs - Date.now()) / 60000));
  const unit = minutes === 1 ? "دقيقة" : minutes === 2 ? "دقيقتين" : minutes <= 10 ? `${minutes} دقائق` : `${minutes} دقيقة`;
  return `${prefix} حاول بعد ${unit}.`;
}

/** Records an attempt and throws an error if the limit is exceeded */
export async function hitLimit(key: string, max: number, windowSeconds: number, message: string) {
  const rows = await db.execute<{ count: number; window_started_at: Date }>(sql`
    insert into action_limits (key, count, window_started_at) values (${key}, 1, now())
    on conflict (key) do update set
      count = case when action_limits.window_started_at < now() - make_interval(secs => ${windowSeconds}) then 1 else action_limits.count + 1 end,
      window_started_at = case when action_limits.window_started_at < now() - make_interval(secs => ${windowSeconds}) then now() else action_limits.window_started_at end
    returning count, window_started_at
  `);
  const row = rows[0];
  if (row && row.count > max) throw new UserError(waitMessage(message, new Date(row.window_started_at).getTime() + windowSeconds * 1000));
}

/** Checks without recording (used for login: we only record failed attempts) */
export async function assertNotLimited(key: string, max: number, windowSeconds: number, message: string) {
  const rows = await db.execute<{ count: number; window_started_at: Date }>(sql`
    select count, window_started_at from action_limits
    where key = ${key} and window_started_at >= now() - make_interval(secs => ${windowSeconds})
  `);
  const row = rows[0];
  if (row && row.count >= max) throw new UserError(waitMessage(message, new Date(row.window_started_at).getTime() + windowSeconds * 1000));
}

export async function clearLimit(key: string) {
  await db.execute(sql`delete from action_limits where key = ${key}`);
}

/** The visitor's address. The site is only reachable through a Cloudflare tunnel, which puts the real address in this header */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("cf-connecting-ip") ?? "local";
}
