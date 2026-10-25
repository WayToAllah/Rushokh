import "server-only";
import { eq } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/server/db";
import * as s from "@/server/db/schema";

/** Site settings editable from the admin panel, with their defaults */
export const SETTING_DEFAULTS = {
  /** Share of the lesson the student must watch inside the site before marking it listened (0 = no condition) */
  lessonWatchThreshold: 0.7,
  /** Name printed under "Rasokh Academy" on the certificate */
  certificateSignatory: "إدارة أكاديمية رسوخ",
  /** Is new signup open? */
  registrationOpen: true,
  /** Show the student's full name in discussions, or the first name only */
  discussionFullNames: false,
  /** Academy contact email (appears on the privacy and terms pages) */
  contactEmail: "",
} as const;

export type SettingKey = keyof typeof SETTING_DEFAULTS;
export type SettingValue<K extends SettingKey> = (typeof SETTING_DEFAULTS)[K] extends boolean
  ? boolean
  : (typeof SETTING_DEFAULTS)[K] extends number
    ? number
    : string;

const loadAll = cache(async () => {
  const rows = await db.select().from(s.settings);
  return new Map(rows.map((r) => [r.key, r.value]));
});

export async function getSetting<K extends SettingKey>(key: K): Promise<SettingValue<K>> {
  const all = await loadAll();
  return (all.has(key) ? all.get(key) : SETTING_DEFAULTS[key]) as SettingValue<K>;
}

export async function getAllSettings() {
  const all = await loadAll();
  return Object.fromEntries(Object.entries(SETTING_DEFAULTS).map(([k, v]) => [k, all.has(k) ? all.get(k) : v])) as {
    [K in SettingKey]: SettingValue<K>;
  };
}

export async function setSetting<K extends SettingKey>(key: K, value: SettingValue<K>, actorId: string) {
  await db
    .insert(s.settings)
    .values({ key, value, updatedById: actorId })
    .onConflictDoUpdate({ target: s.settings.key, set: { value, updatedAt: new Date(), updatedById: actorId } });
}

export async function settingRow(key: SettingKey) {
  const [r] = await db.select().from(s.settings).where(eq(s.settings.key, key));
  return r ?? null;
}
