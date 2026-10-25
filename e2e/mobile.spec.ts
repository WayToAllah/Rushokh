import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("the pages fit the phone screen without horizontal scrolling", async ({ page }) => {
  for (const path of ["/", "/login", "/register"]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(1);
  }
  await login(page, "student@rasokh.test", "password123");
  for (const path of ["/learn", "/learn/curriculum", "/learn/certificates", "/account", "/account/security"]) {
    await page.goto(path);
    await expect(page.locator("h1").first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(1);
  }
});
