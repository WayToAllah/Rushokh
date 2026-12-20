const { test, expect, loginViaUi, expectNoHorizontalScroll } = require("./helpers");

test("تجهيز درس ومعاينته ونشره من رد ChatGPT", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await loginViaUi(page, "admin@rasokh.test", "admin123");
  await page.locator('[data-tab="lesson-import"]').click();
  await expect(page.locator("#importSeries")).not.toHaveValue("");
  await page.locator("#copyPrompt").click();
  await expect(page.locator("#msg-copy")).toHaveClass(/ok/);
  const prompt = await page.evaluate(() => navigator.clipboard.readText());
  const data = JSON.parse(prompt.slice(prompt.indexOf("{")));
  data.title = "عنوان تجريبي " + Date.now();
  data.summary = "<b>ملخص</b>";
  await page.locator("#importReply").fill("```json\n" + JSON.stringify(data) + "\n```");
  await page.locator("#previewImport").click();
  await expect(page.locator("#importDetails")).toContainText(data.summary);
  await page.locator("#importPass").fill("75");
  await expect(page.locator("#importReview")).toBeHidden();
  await page.locator("#previewImport").click();
  await expect(page.locator("#importDetails")).toContainText("75%");
  await page.setViewportSize({ width: 390, height: 800 });
  await expectNoHorizontalScroll(page);
  const saved = page.waitForResponse(r => r.url().endsWith("/api/admin/tests/lesson-import") && r.status() === 201);
  await page.locator("#publishImport").click();
  const { episodeId } = await (await saved).json();
  try {
    await expect(page.locator("#msg-import")).toHaveClass(/ok/);
    await expect(page.locator("#importEpisode")).toContainText(data.title);
  } finally {
    // Student tests share this curriculum. Remove only the episode created above.
    const token = await page.evaluate(() => localStorage.getItem("rasokh_token"));
    const removed = await page.request.delete("/api/admin/content/episodes/" + episodeId, {
      headers: { Authorization: "Bearer " + token }
    });
    expect(removed.ok()).toBeTruthy();
  }
});
