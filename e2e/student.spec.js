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

    await page.route("https://drive.google.com/file/d/abcdefgh123/preview", route => route.fulfill({
      contentType: "text/html; charset=utf-8", body: "<p>صفحات الكتاب</p>",
    }));
    await bookRow().getByRole("link", { name: book.title, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`#book/${book.id}$`));
    await expect(page.locator("#bookRoot h1")).toHaveText(book.title);
    const reader = page.locator("#bookReader iframe");
    await expect(reader).toBeVisible();
    await expect(reader).toHaveAttribute("src", /drive\.google\.com\/file\/d\/abcdefgh123\/preview/);
    await expect(page.frameLocator("#bookReader iframe").getByText("صفحات الكتاب")).toBeVisible();
    await expect(page.locator("#bookPage")).toHaveValue("7");
    await reader.evaluate(frame => frame.dataset.originalReader = "true");
    await page.locator("#bookPage").fill("8");
    await page.getByRole("button", { name: "حفظ التقدم" }).click();
    await expect(page.locator("#bookProgress")).toContainText("صفحة 8 من");
    await expect(reader).toHaveAttribute("data-original-reader", "true");
    await page.reload();
    await expect(page.locator("#bookPage")).toHaveValue("8");
    await expect(reader).toBeVisible();
    await page.locator("#bookRoot .crumbs a").click();
    await expect(bookRow()).toContainText("صفحة 8 من");
    await epRow().getByRole("link", { name: ep.title, exact: true }).click();
    await page.locator("#lessonPanel").getByRole("link", { name: `📖 ${book.title}` }).click();
    await expect(reader).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await expectNoHorizontalScroll(page);
  });

  test("ملف PDF يفتح في قارئ الكتاب والروابط غير المدعومة لها رابط بديل", async ({ page, request }) => {
    const student = await apiRegister(request);
    const admin = await apiLogin(request, "admin@rasokh.test", "admin123");
    const headers = { Authorization: `Bearer ${admin}` };
    const curriculum = await (await request.get("/api/curriculum", { headers: { Authorization: `Bearer ${student.token}` } })).json();
    const pdfUrl = "https://example.test/book.pdf";
    const created = await request.post("/api/admin/content/books", { headers, data: {
      series_id: curriculum.stages[0].subjects[0].series[0].id, title: "كتاب للقراءة", total_pages: 10, file_url: pdfUrl,
    } });
    expect(created.status()).toBe(201);
    const book = await created.json();
    await page.route(pdfUrl, route => route.fulfill({ contentType: "application/pdf", body: "%PDF-1.4\n%%EOF" }));
    await loginViaUi(page, student.email, student.password);
    await page.locator("#curSearch").fill("كتاب للقراءة");
    await page.locator("#searchResults").getByRole("link", { name: /كتاب للقراءة/ }).click();
    await expect(page.locator("#bookReader iframe")).toHaveAttribute("src", pdfUrl);
    const fallback = page.locator("#bookRoot").getByRole("link", { name: /فتح الملف في تبويب جديد/ });
    await expect(fallback).toHaveAttribute("href", pdfUrl);

    const externalUrl = "https://example.test/book";
    await request.patch(`/api/admin/content/books/${book.id}`, { headers, data: { file_url: externalUrl } });
    await page.reload();
    await expect(page.locator("#bookReader")).toHaveCount(0);
    await expect(page.locator("#bookRoot")).toContainText("رابط الكتاب لا يدعم العرض المباشر");
    await expect(fallback).toHaveAttribute("href", externalUrl);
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

  test("مشاركة اختبار السلسلة والحلقة تفتح الاختبار المطلوب بعد الدخول وتحفظ نتيجة الطالب", async ({ page, browser, request }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "share", { value: undefined });
      Object.defineProperty(navigator, "clipboard", { value: { writeText: async url => { window.copiedShareUrl = url; } } });
    });
    const student = await openAsNewStudent(page, request);
    const recipient = await apiRegister(request);
    const curriculum = await (await request.get("/api/curriculum", { headers: { Authorization: `Bearer ${student.token}` } })).json();
    const series = curriculum.stages[0].subjects[0].series[0];
    const seriesTest = series.tests[0];
    const episode = series.episodes[0];
    const admin = await apiLogin(request, "admin@rasokh.test", "admin123");
    const headers = { Authorization: `Bearer ${admin}` };
    const created = await request.post("/api/admin/tests", { headers, data: { series_id: series.id, episode_id: episode.id, title: "اختبار مشاركة الحلقة" } });
    expect(created.status()).toBe(201);
    const episodeTest = await created.json();
    const guest = await browser.newPage();
    try {
      const added = await request.post("/api/admin/tests/questions", { headers, data: { test_id: episodeTest.id, text: "الصدق من الأخلاق الحسنة", type: "true_false", correct: true } });
      expect(added.status()).toBe(201);

      await page.getByRole("button", { name: `مشاركة الاختبار: ${seriesTest.title}`, exact: true }).click();
      const seriesUrl = await page.evaluate(() => window.copiedShareUrl);
      expect(seriesUrl).toBe(new URL(`/student.html#test/${seriesTest.id}`, page.url()).href);
      await guest.goto(seriesUrl);
      await expect(guest.locator("#contentLoginNotice")).toContainText("الاختبار");
      await expect(guest.locator("#testRoot")).toBeEmpty();
      await guest.getByRole("link", { name: "أنشئ حساب جديد" }).click();
      await guest.getByRole("link", { name: "تسجيل الدخول", exact: true }).click();
      await expect(guest.locator("#contentLoginNotice")).toContainText("الاختبار");
      await guest.locator("#loginEmail").fill(recipient.email);
      await guest.locator("#loginPassword").fill(recipient.password);
      await guest.getByRole("button", { name: "دخول", exact: true }).click();
      await expect(guest.locator("#testRoot h1")).toHaveText(seriesTest.title);
      await expect(guest).toHaveURL(seriesUrl);

      await page.goto(`/student.html#lesson/${episode.id}`);
      await page.getByRole("tab", { name: /أسئلة الدرس/ }).click();
      await page.getByRole("button", { name: `مشاركة الاختبار: ${episodeTest.title}`, exact: true }).click();
      const episodeUrl = await page.evaluate(() => window.copiedShareUrl);
      expect(episodeUrl).toBe(new URL(`/student.html#test/${episodeTest.id}`, page.url()).href);
      await guest.goto(episodeUrl);
      await expect(guest.locator("#testRoot h1")).toHaveText(episodeTest.title);
      await expect(guest.locator("#testRoot .crumbs")).toContainText(episode.title);
      await guest.setViewportSize({ width: 390, height: 844 });
      await expectNoHorizontalScroll(guest);
      await guest.locator("#testRoot").getByRole("button", { name: "بدء الاختبار" }).click();
      await expect(guest.locator("#testForm")).toContainText("الصدق من الأخلاق الحسنة");
      await guest.locator("#testForm .opt-label", { hasText: /^\s*صح\s*$/ }).click();
      await guest.locator("#testForm").getByRole("button", { name: "تسليم الإجابات" }).click();
      await expect(guest.locator(".result-banner.pass")).toBeVisible();
      await guest.locator("#closeTestBtn").click();
      await expect(guest.locator("#testRoot")).toContainText("✓ ناجح");
      await guest.reload();
      await expect(guest.locator("#testRoot")).toContainText("✓ ناجح");

      const tree = await (await request.get("/api/admin/content/tree", { headers })).json();
      const lockedTest = tree[1].subjects.flatMap(subject => subject.series).flatMap(s => s.tests)[0];
      await guest.goto(new URL(`/student.html#test/${lockedTest.id}`, guest.url()).href);
      await expect(guest.locator("#testRoot")).toContainText("مرحلة لم تُفتح لك بعد");
      await expect(guest.locator("#testRoot")).not.toContainText(lockedTest.title);
      await expect(guest.locator("#testRoot").getByRole("button", { name: "بدء الاختبار" })).toHaveCount(0);
    } finally {
      await guest.close();
      await request.delete(`/api/admin/tests/${episodeTest.id}`, { headers });
    }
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

  test("قائمة الحساب بتجمع الإعدادات وبتحفظ بيانات التواصل وحجم الخط", async ({ page, request }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const student = await openAsNewStudent(page, request, "محمد عبد الكريم");
    const toggle = page.locator("#btnAccountMenu");
    const menu = page.locator("#accountMenu");
    await expect(toggle).toBeVisible();
    await expect(page.locator("#studentAvatar")).toHaveText("مع");
    await expect(menu).toBeHidden();
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    for (const label of ["بيانات حسابي", "تقريري", "شهادة المرحلة", "تغيير كلمة المرور", "تسجيل خروج"]) {
      await expect(menu.getByRole("button", { name: label, exact: true })).toBeVisible();
    }
    await expectNoHorizontalScroll(page);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(toggle).toBeFocused();
    await toggle.click();
    await menu.getByRole("button", { name: "أكبر", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-font-size", "extra-large");
    await expectNoHorizontalScroll(page);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-font-size", "extra-large");
    await toggle.click();
    await expect(menu.getByRole("button", { name: "أكبر", exact: true })).toHaveAttribute("aria-pressed", "true");
    await menu.getByRole("button", { name: "بيانات حسابي", exact: true }).click();
    await expect(menu).toBeHidden();
    await expect(page.locator("#profileEmail")).toHaveText(student.email);
    await expect(page.locator("#profileName")).toHaveText("محمد عبد الكريم");
    await page.locator("#profilePhone").fill("01012345678");
    await page.locator("#profileAge").fill("28");
    await page.locator("#profileGovernorate").fill("الجيزة");
    await page.locator("#profileAddress").fill("حي الدقي");
    await page.getByRole("button", { name: "حفظ البيانات" }).click();
    await expect(page.locator("#profileMsg")).toHaveText("تم حفظ بيانات الحساب.");
    await page.locator('#profileOverlay [data-close="profileOverlay"]').click();
    await page.reload();
    await toggle.click();
    await menu.getByRole("button", { name: "بيانات حسابي", exact: true }).click();
    await expect(page.locator("#profilePhone")).toHaveValue("01012345678");
    await expect(page.locator("#profileAge")).toHaveValue("28");
    await expect(page.locator("#profileAddress")).toHaveValue("حي الدقي");
    await expect(page.locator("#profileGovernorate")).toHaveValue("الجيزة");
    await expectNoHorizontalScroll(page);
    await page.locator('#profileOverlay [data-close="profileOverlay"]').click();
    await toggle.click();
    await menu.getByRole("button", { name: "تغيير كلمة المرور", exact: true }).click();
    await expect(page.locator("#passwordOverlay")).toBeVisible();
    await page.locator('#passwordOverlay [data-close="passwordOverlay"]').click();
    await toggle.click();
    await menu.getByRole("button", { name: "شهادة المرحلة", exact: true }).click();
    await expect(page.locator("#certModalBody")).toContainText("التمهيدية");
    await page.locator('#certOverlay [data-close="certOverlay"]').click();
    await toggle.click();
    await menu.getByRole("button", { name: "عادي", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-font-size", "normal");
    await page.locator(".brand").click();
    await expect(menu).toBeHidden();
  });

  test("الخروج بنافذة بتصميم الموقع: إلغاء بيفضل، وخروج بيطلّع", async ({ page, request }) => {
    await openAsNewStudent(page, request);
    let nativeDialog = false;
    page.on("dialog", d => { nativeDialog = true; d.dismiss(); });
    await page.locator("#btnAccountMenu").click();
    await page.locator("#btnLogout").click();
    const box = page.getByRole("alertdialog");
    await expect(box).toContainText("هل تريد تسجيل الخروج؟");
    await page.keyboard.press("Escape");
    await expect(box).toBeHidden();
    await expect(page).toHaveURL(/student\.html/);
    await page.locator("#btnAccountMenu").click();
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
    await page.locator("#btnAccountMenu").click();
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
