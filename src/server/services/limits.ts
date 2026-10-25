import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/server/db";
import { UserError } from "@/server/errors";

/**
 * A request limit for an action (comments, attempts...). Stored in the database, so it doesn't reset when the server restarts,
 * and it's atomic (a single query), so it can't be bypassed with simultaneous requests.
 */
export async function hitLimit(key: string, max: number, windowSeconds: number, message: string) {
  const rows = await db.execute<{ count: number; window_started_at: Date }>(sql`
    insert into action_limits (key, count, window_started_at) values (${key}, 1, now())
    on conflict (key) do update set
      count = case when action_limits.window_started_at < now() - make_interval(secs => ${windowSeconds}) then 1 else action_limits.count + 1 end,
      window_started_at = case when action_limits.window_started_at < now() - make_interval(secs => ${windowSeconds}) then now() else action_limits.window_started_at end
    returning count, window_started_at
  `);
  const row = rows[0];
  if (row && row.count > max) {
    const resetAt = new Date(row.window_started_at).getTime() + windowSeconds * 1000;
    const minutes = Math.max(1, Math.ceil((resetAt - Date.now()) / 60000));
    throw new UserError(`${message} حاول بعد ${minutes} ${minutes === 1 ? "دقيقة" : minutes === 2 ? "دقيقتين" : minutes <= 10 ? "دقائق" : "دقيقة"}.`);
  }
}
