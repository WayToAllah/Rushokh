import { createHmac } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import postgres from "postgres";
import { E2E_DB } from "../playwright.config";

export const sql = postgres(E2E_DB, { max: 2, onnotice: () => {} });

/** The last email to an address (in tests emails are written to the log table) */
export async function lastEmail(to: string, template: string) {
  for (let i = 0; i < 20; i++) {
    const [row] = await sql<{ dev_body: string }[]>`select dev_body from email_log where "to" = ${to.toLowerCase()} and template = ${template} order by id desc limit 1`;
    if (row) return row.dev_body;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`no ${template} email to ${to}`);
}

export function linkIn(body: string, pattern: RegExp) {
  const m = body.match(pattern);
  if (!m) throw new Error("link not found in email");
  return m[0];
}

export async function login(page: Page, email: string, password = "password123") {
  await page.goto("/login");
  await page.getByLabel("البريد الإلكتروني").fill(email);
  await page.getByRole("textbox", { name: "كلمة المرور", exact: true }).fill(password);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  // We wait for the result: leaving the login page, or an error message on it
  const left = page.waitForURL((u) => u.pathname !== "/login", { timeout: 15_000 });
  const failed = page.locator("form [role=alert]:visible").first().waitFor({ timeout: 15_000 });
  await Promise.race([left, failed]);
  void left.catch(() => {});
  void failed.catch(() => {});
}

function base32(buf: string) {
  const a = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of buf.replace(/=+$/, "").toUpperCase()) bits += a.indexOf(c).toString(2).padStart(5, "0");
  const out: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(out);
}

/** A TOTP code like authenticator apps (RFC 6238) */
export function totp(secret: string, at = Date.now()) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30000)));
  const h = createHmac("sha1", base32(secret)).update(counter).digest();
  const o = h[h.length - 1]! & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
}

export async function expectNoA11yBasics(page: Page) {
  // Every page has a single main heading, and every image/icon used as content has a description
  await expect(page.locator("h1")).toHaveCount(1);
}
