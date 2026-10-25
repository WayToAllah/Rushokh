import "server-only";
import { and, desc, eq, gte, isNull, sql } from "drizzle-orm";
import { db } from "@/server/db";
import * as s from "@/server/db/schema";

const daysAgo = (n: number) => new Date(Date.now() - n * 86400_000);
// Inside raw sql expressions the date is passed as text with an explicit type (the driver doesn't serialize Date there)
const since = (n: number) => sql`${daysAgo(n).toISOString()}::timestamptz`;

export async function overviewStats() {
  const student = and(eq(s.users.role, "student"), isNull(s.users.deletedAt));
  const [[totals], [active], byStage, [certs], recent] = await Promise.all([
    db
      .select({
        total: sql<number>`count(*)::int`,
        newMonth: sql<number>`count(*) filter (where ${s.users.createdAt} >= ${since(30)})::int`,
        unverified: sql<number>`count(*) filter (where not ${s.users.emailVerified})::int`,
        suspended: sql<number>`count(*) filter (where ${s.users.status} = 'suspended')::int`,
      })
      .from(s.users)
      .where(student),
    db
      .select({ n: sql<number>`count(distinct ${s.sessions.userId})::int` })
      .from(s.sessions)
      .innerJoin(s.users, eq(s.users.id, s.sessions.userId))
      .where(and(student, gte(s.sessions.updatedAt, daysAgo(7)))),
    db
      .select({ stageId: s.stages.id, title: s.stages.title, n: sql<number>`count(${s.studentProfiles.userId})::int` })
      .from(s.stages)
      .leftJoin(s.studentProfiles, eq(s.studentProfiles.currentStageId, s.stages.id))
      .leftJoin(s.users, eq(s.users.id, s.studentProfiles.userId))
      .where(and(isNull(s.stages.archivedAt), sql`(${s.users.id} is null or (${s.users.role} = 'student' and ${s.users.deletedAt} is null))`))
      .groupBy(s.stages.id)
      .orderBy(s.stages.position, s.stages.id),
    db
      .select({ month: sql<number>`count(*) filter (where ${s.stageCompletions.completedAt} >= ${since(30)})::int`, total: sql<number>`count(*)::int` })
      .from(s.stageCompletions)
      .where(isNull(s.stageCompletions.revokedAt)),
    db
      .select({ id: s.users.id, name: s.users.name, email: s.users.email, createdAt: s.users.createdAt, verified: s.users.emailVerified })
      .from(s.users)
      .where(student)
      .orderBy(desc(s.users.createdAt))
      .limit(6),
  ]);
  return { totals: totals!, active7: active?.n ?? 0, byStage, certificates: certs!, recent };
}
