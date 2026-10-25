import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test.describe("security", () => {
  test("the direct auth paths are closed, and only the site's actions are allowed", async ({ request }) => {
    for (const path of ["sign-up/email", "sign-in/email", "request-password-reset", "change-password", "update-user"]) {
      const r = await request.post(`/api/auth/${path}`, { data: {}, headers: { origin: "http://localhost:3100" } });
      expect(r.status(), path).toBe(404);
    }
  });

  test("security headers", async ({ request }) => {
    const r = await request.get("/login");
    const h = r.headers();
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-powered-by"]).toBeUndefined();
  });

  test("pages are protected by role", async ({ page }) => {
    await page.goto("/learn");
    await expect(page).toHaveURL(/\/login\?next=%2Flearn/);
    await login(page, "student@rasokh.test", "password123");
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/learn$/);
    const res = await page.request.get("/admin/reports/students.xlsx");
    expect(res.status()).toBe(403);
  });

  test("the session cookie isn't readable from JavaScript", async ({ page }) => {
    await login(page, "student@rasokh.test", "password123");
    await expect(page).toHaveURL(/\/learn$/);
    expect(await page.evaluate(() => document.cookie)).not.toContain("session_token");
  });
});
