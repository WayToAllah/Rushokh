import { sql } from "drizzle-orm";
import { db } from "@/server/db";

/**
 * For deployment and monitoring: 200 only if the server is up and the database responds.
 * Shows nothing sensitive (just the version, to confirm which release is running).
 */
export async function GET() {
  try {
    await db.execute(sql`select 1`);
    return Response.json({ ok: true, version: process.env.RELEASE_ID ?? "dev" }, { headers: { "cache-control": "no-store" } });
  } catch {
    return Response.json({ ok: false }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
