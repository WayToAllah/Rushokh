import "server-only";
import { headers } from "next/headers";
import { db } from "@/server/db";
import * as s from "@/server/db/schema";

/** Records an admin action in the activity log. A logging failure doesn't stop the action, but it's printed in the server log */
export async function audit(
  actorId: string | null,
  action: string,
  entity: { type: string; id?: string | number | null },
  summary: string,
  meta?: Record<string, unknown>,
) {
  let ip: string | null = null;
  try {
    ip = (await headers()).get("cf-connecting-ip");
  } catch {
    // Outside a request (scripts or tests)
  }
  try {
    await db.insert(s.auditLogs).values({
      actorId,
      action,
      entityType: entity.type,
      entityId: entity.id == null ? null : String(entity.id),
      summary,
      meta,
      ipAddress: ip,
    });
  } catch (err) {
    console.error("[audit] failed to write log entry:", err);
  }
}
