import "server-only";
import { randomInt } from "node:crypto";
import { and, eq, isNull, or } from "drizzle-orm";
import { db } from "@/server/db";
import * as s from "@/server/db/schema";

// Letters and numbers with no ambiguity (no 0/O or 1/I/L)
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/** Certificate code like RSK-7KQ2-M9XD: hard to guess, and anyone can verify it on the certificate verification page */
export function newCertificateCode(): string {
  const pick = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  return `RSK-${pick()}-${pick()}`;
}

export function normalizeCertificateCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

/** Public lookup on the verification page: name, stage and date only */
export async function findCertificate(code: string) {
  const c = normalizeCertificateCode(code);
  const [row] = await db
    .select({
      code: s.stageCompletions.certificateCode,
      legacyNumber: s.stageCompletions.legacyNumber,
      completedAt: s.stageCompletions.completedAt,
      snapshot: s.stageCompletions.snapshot,
      revokedAt: s.stageCompletions.revokedAt,
    })
    .from(s.stageCompletions)
    .where(or(eq(s.stageCompletions.certificateCode, c), eq(s.stageCompletions.legacyNumber, c)))
    .limit(1);
  return row ?? null;
}

export async function certificatesOf(userId: string) {
  return db
    .select()
    .from(s.stageCompletions)
    .where(and(eq(s.stageCompletions.userId, userId), isNull(s.stageCompletions.revokedAt)))
    .orderBy(s.stageCompletions.completedAt);
}
