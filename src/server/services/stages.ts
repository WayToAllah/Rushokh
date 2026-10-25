import "server-only";
import { and, asc, eq, isNull } from "drizzle-orm";
import { db } from "@/server/db";
import { stages } from "@/server/db/schema";

/** Published stages in study order (excluding archived ones) */
export async function publishedStages() {
  return db
    .select()
    .from(stages)
    .where(and(eq(stages.status, "published"), isNull(stages.archivedAt)))
    .orderBy(asc(stages.position), asc(stages.id));
}

export async function firstStageId(): Promise<number | null> {
  const [first] = await publishedStages();
  return first?.id ?? null;
}
