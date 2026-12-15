// صفحة الطالب: المنهج، تعليم الحلقات، الخروج، والأمان في عرض الأسماء
const { test, expect, apiRegister, apiLogin, loginViaUi, expectNoHorizontalScroll } = require("./helpers");

async function openAsNewStudent(page, request, name) {
  const s = await apiRegister(request, name);
  await loginViaUi(page, s.email, s.password);
  await expect(page).toHaveURL(/student\.html/);
  return s;
}

test.describe("صفحة الطالب", () => {
  test("الطالب الجديد في التمهيدية، والمراحل الجاية مقفولة", async ({ page, request }) => {
    await openAsNewStudent(page, request);
    await expect(page.locator("#sanadChain .label").first()).toHaveText("التمهيدية");
    await expect(page.locator(".stage-banner")).toContainText("التمهيدية");
    await expect(page.locator(".stage-banner")).toContainText("0 من 2 حلقة");
  });

  test("تسجيل سماع حلقة من صفحة الدرس بيحدّث المنهج والنسبة بعد الرجوع", async ({ page, request }) => {
    await openAsNewStudent(page, request);
    const firstRow = page.locator(".item-row").first();
    await expect(firstRow.getByRole("button", { name: "مشاركة الدرس:" })).toBeVisible();
    await expect(firstRow.getByRole("button", { name: /مسموعة|اتسمعت/ })).toHaveCount(0);
    await expect(firstRow.locator(".listen-badge")).toHaveCount(0);
    await firstRow.locator(".item-title-link").click();
    const btn = page.locator("#lessonListen");
    await expect(btn).toHaveText("علّمتها مسموعة");
    await expect(btn).toHaveAttribute("aria-pressed", "false");
    await btn.click();
    await expect(page.locator("#lessonListen")).toHaveText("✓ اتسمعت");
    await expect(page.locator("#lessonListen")).toHaveAttribute("aria-pressed", "true");
    await page.locator(".crumbs a").first().click();
    await expect(firstRow.locator(".listen-badge")).toHaveText("✓ اتسمعت");
    await expect(page.locator(".stage-banner")).toContainText("1 من 2 حلقة");
  });

  test("الطالب يسجل سماع كل حلقات السلسلة مرة واحدة من الموبايل", async ({ page, request }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openAsNewStudent(page, request);
    const series = page.locator(".series-block").first();
    const bulk = series.getByRole("button", { name: "سمعت السلسلة كاملة" });
    await expect(bulk).toBeVisible();
    await expectNoHorizontalScroll(page);

    await bulk.click();
    const dialog = page.getByRole("alertdialog");
    await dialog.getByRole("button", { name: "إلغاء" }).click();
    await expect(series.locator(".series-items .listen-badge")).toHaveCount(0);

    await bulk.click();
    await dialog.getByRole("button", { name: "تسجيل الاستماع" }).click();
    await expect(series.getByText("✓ اتسمعت السلسلة كاملة", { exact: true })).toBeVisible();
    await expect(series.locator(".series-items .listen-badge")).toHaveCount(2);
    await expect(series.locator(".page-input").first()).toHaveValue("0");
    await page.reload();
    await expect(series.getByText("✓ اتسمعت السلسلة كاملة", { exact: true })).toBeVisible();
  });

  test("البحث بيلاقي الدروس المفتوحة بس، ومسار الدرس بيفتح السلسلة، والسلسلة بتتفتح وتتقفل بالسهم", async ({ page, request }) => {
    await openAsNewStudent(page, request);
    const title = await page.locator(".item-title-link").first().textContent();
    // مرحلة مقفولة: الطالب الجديد ما يلاقيش حاجة منها
    await page.locator("#curSearch").fill("معرفة دين الاسلام");
    await expect(page.locator("#searchResults")).toContainText("مفيش نتايج");
    await page.locator("#curSearch").fill(title.slice(0, 6));
    await expect(page.locator(".search-result").first()).toContainText(title);
    await page.locator(".search-result").first().click();
    await expect(page.locator("#lessonRoot h1")).toHaveText(title);

    // المسار: دوسة على اسم السلسلة بترجّع للمنهج والسلسلة مفتوحة
    const crumbs = page.locator(".crumbs a");
    await crumbs.last().click();
    await expect(page.locator("#lessonRoot")).toBeHidden();
    await expect(page.locator("#curSearch")).toHaveValue("");
    await expect(page.locator(".series-block.open").first()).toBeVisible();

    const series = page.locator(".series-block").first();
    await series.locator(".series-toggle").click();
    await expect(series).not.toHaveClass(/open/);
    await expect(series.locator(".item-row").first()).toBeHidden();
    await series.locator(".series-toggle").click();
    await expect(series.locator(".item-row").first()).toBeVisible();
  });

  test("حلقة ليها فيديو وكتاب ليه ملف: الدرس بيفتح في صفحته، والرجوع بيرجّع للمنهج من غير ما الحالة تتغير", async ({ page, request }) => {
    const admin = await apiLogin(request, "admin@rasokh.test", "admin123");
    const s = await apiRegister(request);
    const cur = await (await request.get("/api/curriculum", { headers: { Authorization: `Bearer ${s.token}` } })).json();
    const series = cur.stages[0].subjects[0].series[0];
    const ep = series.episodes[0], book = series.books[0];
    const asAdmin = { Authorization: `Bearer ${admin}` };
    await request.patch(`/api/admin/content/episodes/${ep.id}`, { headers: asAdmin, data: { url: "https://youtu.be/dQw4w9WgXcQ" } });
    await request.patch(`/api/admin/content/books/${book.id}`, { headers: asAdmin, data: { file_url: "https://drive.google.com/file/d/abcdefgh123/view" } });

    await loginViaUi(page, s.email, s.password);
    const epRow = () => page.locator(".item-row", { hasText: ep.title });
    await epRow().getByRole("link", { name: ep.title, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`#lesson/${ep.id}$`));
    await expect(page.locator("#lessonPlayer iframe")).toBeVisible();
    await page.goBack();
    await expect(page.locator("#lessonRoot")).toBeHidden();
    await expect(epRow().locator(".listen-badge")).toHaveCount(0);

    const bookRow = () => page.locator(".item-row", { hasText: book.title });
    await bookRow().locator("input").fill("7");
    await bookRow().getByRole("button", { name: "تحديث" }).click();
    await expect(bookRow()).toContainText("صفحة 7 من");

    await page.goto(`/student.html#book/${book.id}`);
    await page.locator("#bookRoot").getByRole("button", { name: "فتح ملف الكتاب" }).click();
    await expect(page.locator("#viewerTitle")).toHaveText(book.title);
    await expect(page.locator("#viewerFrame iframe")).toHaveAttribute("src", /drive\.google\.com\/file\/d\/abcdefgh123\/preview/);
  });

  test("روابط مشاركة الدرس والكتاب ترجع للمحتوى نفسه بعد الدخول", async ({ page, browser, request }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "share", { value: undefined });
      Object.defineProperty(navigator, "clipboard", { value: {
        writeText: async url => { window.copiedShareUrl = url; },
      } });
    });
    const student = await openAsNewStudent(page, request);
    const recipient = await apiRegister(request);
    const headers = { Authorization: `Bearer ${student.token}` };
    const curriculum = await (await request.get("/api/curriculum", { headers })).json();
    const series = curriculum.stages[0].subjects[0].series[0];

    for (const [kind, label, item] of [["lesson", "الدرس", series.episodes[0]], ["book", "الكتاب", series.books[0]]]) {
      await page.getByRole("button", { name: `مشاركة ${label}: ${item.title}`, exact: true }).click();
      const url = await page.evaluate(() => window.copiedShareUrl);
      expect(url).toBe(new URL(`/student.html#${kind}/${item.id}`, page.url()).href);
      await expect(page.locator("#toast")).toContainText("اتنسخ رابط المشاركة");

      const guest = await browser.newPage();
      try {
        await guest.goto(url);
        await expect(guest.locator("#contentLoginNotice")).toHaveText(`محتاج تسجّل الدخول عشان تفتح ${label}.`);
        await expect(guest.locator(`#${kind}Root`)).toBeEmpty();
        if (kind === "book") {
          await guest.getByRole("link", { name: "أنشئ حساب جديد" }).click();
          await guest.getByRole("link", { name: "تسجيل الدخول", exact: true }).click();
          await expect(guest.locator("#contentLoginNotice")).toBeVisible();
        }
        await guest.locator("#loginEmail").fill(recipient.email);
        await guest.locator("#loginPassword").fill(recipient.password);
        await guest.getByRole("button", { name: "دخول", exact: true }).click();
        await expect(guest.locator(`#${kind}Root h1`)).toHaveText(item.title);
        await expect(guest).toHaveURL(url);
        await guest.reload();
        await expect(guest.locator(`#${kind}Root h1`)).toHaveText(item.title);
      } finally {
        await guest.close();
      }
    }

    const admin = await apiLogin(request, "admin@rasokh.test", "admin123");
    const tree = await (await request.get("/api/admin/content/tree", { headers: { Authorization: `Bearer ${admin}` } })).json();
    const lockedBook = tree[1].subjects.flatMap(subject => subject.series).flatMap(series => series.books)[0];
    await page.goto(`/student.html#book/${lockedBook.id}`);
    await expect(page.locator("#bookRoot")).toContainText("مرحلة لم تُفتح لك بعد");
    await expect(page.locator("#bookRoot")).not.toContainText(lockedBook.title);
  });

  test("شاشة الدخول في صفحة الطالب فيها رابط نسيت كلمة المرور، وبترفض الخانات الفاضية برسالة الموقع", async ({ page }) => {
    await page.goto("/student.html");
    await expect(page.locator("#loginOverlay")).toBeVisible();
    await expect(page.getByRole("link", { name: "نسيت كلمة المرور؟" })).toHaveAttribute("href", "index.html#forgot");
    await page.locator("#loginSubmitBtn").click();
    await expect(page.locator("#loginError")).toContainText("البريد الإلكتروني");
    await expect(page.locator("#loginEmail")).toHaveClass(/invalid/);
  });

  test("اسم فيه كود بيتعرض كنص ومابيتنفذش", async ({ page, request }) => {
    const evil = `<img src=x onerror="window.__xss=1">`;
    await openAsNewStudent(page, request, evil);
    await expect(page.locator("#studentNameLbl")).toHaveText(evil);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
    expect(await page.locator("#studentNameLbl img").count()).toBe(0);
  });

  test("الخروج بنافذة بتصميم الموقع: إلغاء بيفضل، وخروج بيطلّع", async ({ page, request }) => {
    await openAsNewStudent(page, request);
    let nativeDialog = false;
    page.on("dialog", d => { nativeDialog = true; d.dismiss(); });
    await page.locator("#btnLogout").click();
    const box = page.getByRole("alertdialog");
    await expect(box).toContainText("هل تريد تسجيل الخروج؟");
    await page.keyboard.press("Escape");
    await expect(box).toBeHidden();
    await expect(page).toHaveURL(/student\.html/);
    await page.locator("#btnLogout").click();
    await page.getByRole("alertdialog").getByRole("button", { name: "خروج" }).click();
    await expect(page).toHaveURL(/index\.html/);
    expect(nativeDialog).toBe(false);
  });
});

test.describe("تقرير الطالب", () => {
  test("بيتعرض بالسلاسل وتحت كل سلسلة شريط نسبة", async ({ page, request }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    if (process.env.REPORT_SHOT) await page.emulateMedia({ reducedMotion: "reduce" });
    const admin = await apiLogin(request, "admin@rasokh.test", "admin123");
    const headers = { Authorization: `Bearer ${admin}` };
    const tree = await request.get("/api/admin/content/tree", { headers });
    expect(tree.ok()).toBe(true);
    const stage = (await tree.json()).find(s => s.name === "التمهيدية");

    // سلسلة منفصلة عشان الاختبارات التانية ممكن تضيف أسئلة للحلقات التجريبية.
    const seriesName = "سلسلة اختبار تقرير الطالب";
    const created = await request.post("/api/admin/content/series", {
      headers, data: { name: seriesName, stage_subject_id: stage.subjects[0].stage_subject_id },
    });
    expect(created.status()).toBe(201);
    const { id: seriesId } = await created.json();
    const addEpisode = async title => {
      const response = await request.post("/api/admin/content/episodes", {
        headers, data: { title, series_id: seriesId },
      });
      expect(response.status()).toBe(201);
      return response.json();
    };
    const first = await addEpisode("الحلقة الأولى لتقرير الطالب");
    await addEpisode("الحلقة الثانية لتقرير الطالب");

    await openAsNewStudent(page, request);
    await page.goto(`/student.html#lesson/${first.id}`);
    await page.locator("#lessonListen").click();
    await expect(page.locator("#lessonListen")).toHaveText("✓ اتسمعت");
    await page.locator(".crumbs a").first().click();
    await page.locator("#btnReport").click();
    const card = page.locator(".series-progress").filter({ has: page.getByText(seriesName, { exact: true }) });
    const progress = card.getByRole("progressbar", { name: seriesName });
    await expect(progress).toHaveAttribute("aria-valuenow", "50");
    await expect(progress).toHaveCSS("height", "44px");
    await expect(progress.locator(".sp-pct")).toHaveText("50%");
    await expect(progress.locator(".sp-pct")).toBeVisible();
    await expect(progress.locator(".sp-fill")).toHaveAttribute("style", /width:\s*50%/);
    await expect(card).toContainText("1 من 2 حلقة");
    await expectNoHorizontalScroll(page);
    if (process.env.REPORT_SHOT) {
      await card.locator("summary").click();
      await page.screenshot({ path: process.env.REPORT_SHOT });
    }
  });
});
