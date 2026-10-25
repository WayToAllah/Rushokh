import "server-only";
import { and, desc, eq, ilike, lt, or, type SQL } from "drizzle-orm";
import { db } from "@/server/db";
import * as s from "@/server/db/schema";

export async function auditEntries({ q, actor, before, limit = 50 }: { q?: string; actor?: string; before?: number; limit?: number }) {
  const where: SQL[] = [];
  if (q) where.push(or(ilike(s.auditLogs.summary, `%${q}%`), ilike(s.auditLogs.action, `%${q}%`))!);
  if (actor) where.push(eq(s.auditLogs.actorId, actor));
  if (before) where.push(lt(s.auditLogs.id, before));
  const rows = await db
    .select({
      id: s.auditLogs.id,
      action: s.auditLogs.action,
      summary: s.auditLogs.summary,
      createdAt: s.auditLogs.createdAt,
      ip: s.auditLogs.ipAddress,
      actorName: s.users.name,
      actorId: s.auditLogs.actorId,
    })
    .from(s.auditLogs)
    .leftJoin(s.users, eq(s.users.id, s.auditLogs.actorId))
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(s.auditLogs.id))
    .limit(limit + 1);
  return { rows: rows.slice(0, limit), nextBefore: rows.length > limit ? rows[limit - 1]!.id : null };
}
