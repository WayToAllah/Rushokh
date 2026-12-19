// لوحة المشرف: إضافة محتوى، الحذف بتأكيد، ونقل طالب لمرحلة خلّصها
const { test, expect, apiRegister, apiLogin, loginViaUi, expectNoHorizontalScroll } = require("./helpers");

test.beforeEach(async ({ page }) => {
  await loginViaUi(page, "admin@rasokh.test", "admin123");
  await expect(page).toHaveURL(/admin\.html/);
});

test.describe("لوحة المشرف", () => {
  test("فورم فاضي بيطلّع رسالة الموقع في مكانها بدل فقاعة المتصفح", async ({ page }) => {
    await page.locator("#formStage").getByRole("button", { name: "إضافة" }).click();
    await expect(page.locator("#msg-stage")).toHaveText('املأ خانة "اسم المرحلة".');
    await expect(page.locator("#msg-stage")).toHaveClass(/err/);
    await expect(page.locator("#stageName")).toHaveClass(/invalid/);
    expect(await page.locator("#formStage").evaluate(f => f.noValidate)).toBe(true);
    await page.locator("#stageName").fill("x");
    await expect(page.locator("#stageName")).not.toHaveClass(/invalid/);
  });

  test("رابط حلقة مكتوب غلط بيقول لازم يبدأ بـ http", async ({ page }) => {
    await page.locator("#episodeTitle").fill("حلقة");
    await page.locator("#episodeUrl").fill("youtube.com/watch?v=abc");
    await page.locator("#formEpisode").getByRole("button", { name: "إضافة" }).click();
    await expect(page.locator("#msg-episode")).toContainText("http://");
  });

  test("رقم الحلقة بيتملى لوحده، والرقم المكرر بيترفض قبل ما يتبعت، والسلسلة بتفضل مختارة بعد الإضافة", async ({ page }) => {
    const num = page.locator("#episodeNumber");
    // نستنى المحتوى يتحمّل الأول، عشان التحميل ما يرجّعش الرقم بعد ما نكتبه
    await expect(page.locator("#contentTree .tree-series").first()).toBeAttached();
    const intro = await page.locator("#episodeSeries option", { hasText: "مدخل إلى طلب العلم" }).first().getAttribute("value");
    await page.locator("#episodeSeries").selectOption(intro);
    await expect(page.locator("#episodeNumberHint")).toContainText("الأرقام المستخدمة");
    const next = Number(await num.inputValue());
    await num.fill("1");
    await expect(page.locator("#episodeNumberHint")).toContainText("الرقم 1 مستخدم");
    await page.locator("#episodeTitle").fill("حلقة مكررة");
    await page.locator("#formEpisode").getByRole("button", { name: "إضافة" }).click();
    await expect(page.locator("#msg-episode")).toContainText("الرقم 1 مستخدم");
    await num.fill(String(next));
    const series = await page.locator("#episodeSeries").inputValue();
    await page.locator("#formEpisode").getByRole("button", { name: "إضافة" }).click();
    await expect(page.locator("#msg-episode")).toHaveText("تمت إضافة الحلقة.");
    await expect(page.locator("#episodeSeries")).toHaveValue(series);
    await expect(num).toHaveValue(String(next + 1));

    // نمسح الحلقة التجريبية عشان اختبارات الطالب بتعد حلقات التمهيدية
    await page.evaluate(async ({ seriesId, title }) => {
      const headers = { Authorization: "Bearer " + localStorage.getItem("rasokh_token"), "Content-Type": "application/json" };
      const tree = await (await fetch("/api/admin/content/tree", { headers })).json();
      const ep = tree.flatMap(st => st.subjects).flatMap(x => x.series).find(x => String(x.id) === seriesId)
        .episodes.find(e => e.title === title);
      await fetch("/api/admin/content/episodes/" + ep.id, { method: "DELETE", headers });
    }, { seriesId: series, title: "حلقة مكررة" });
  });

  test("تعديل الحلقة بينقلها لسلسلة تانية من غير مسح", async ({ page, request }) => {
    const token = await page.evaluate(() => localStorage.getItem("rasokh_token"));
    const headers = { Authorization: `Bearer ${token}` };
    const tree = await (await request.get("/api/admin/content/tree", { headers })).json();
    // مرحلة غير التمهيدية عشان عدد حلقات الطالب الجديد ما يتأثرش
    const ss = tree.slice(1).find(st => st.subjects.length).subjects[0].stage_subject_id;
    const mk = async name => (await (await request.post("/api/admin/content/series", { headers, data: { stage_subject_id: ss, name } })).json()).id;
    const from = await mk(`سلسلة قديمة ${Date.now()}`), to = await mk(`سلسلة جديدة ${Date.now()}`);
    const ep = await (await request.post("/api/admin/content/episodes", { headers, data: { series_id: from, title: "حلقة هتتنقل" } })).json();

    await page.reload();
    await page.locator('.tab-btn[data-tab="content-view"]').click();
    await page.locator("#treeSearch").fill("حلقة هتتنقل"); // البحث بيفتح مكانها
    await page.locator(`[data-edit="episode:${ep.id}"]`).click();
    await page.locator("#editFields select").first().selectOption(String(to));
    await page.locator("#editForm").getByRole("button", { name: "حفظ التعديل" }).click();
    await expect(page.locator("#editOverlay")).toBeHidden();
    const after = await (await request.get("/api/admin/content/tree", { headers })).json();
    const series = after.flatMap(st => st.subjects).flatMap(x => x.series);
    expect(series.find(x => x.id === to).episodes.map(e => e.title)).toContain("حلقة هتتنقل");
    expect(series.find(x => x.id === from).episodes).toHaveLength(0);
    for (const id of [from, to]) await request.delete(`/api/admin/content/series/${id}`, { headers });
  });

  test("سؤال من غير نص وخيارات بيقول الخانات الناقصة بالاسم", async ({ page }) => {
    await page.locator('.tab-btn[data-tab="tests"]').click();
    await page.locator("#formQuestion").getByRole("button").last().click();
    await expect(page.locator("#msg-question")).toContainText("نص السؤال");
    await expect(page.locator("#msg-question")).toContainText("خيار 1");
  });

  test("شجرة الاختبارات تتفتح حسب المنهج والبحث بيوصل لنص السؤال", async ({ page, request }) => {
    const token = await page.evaluate(() => localStorage.getItem("rasokh_token"));
    const headers = { Authorization: `Bearer ${token}` };
    const tree = await (await request.get("/api/admin/content/tree", { headers })).json();
    const stage = tree.slice(1).find(s => s.subjects.length);
    const subject = stage.subjects[0];
    async function create(path, data) {
      const response = await request.post(`/api/admin/${path}`, { headers, data });
      expect(response.status()).toBe(201);
      return response.json();
    }
    const series = await create("content/series", { stage_subject_id: subject.stage_subject_id, name: "سلسلة تنظيم الاختبارات" });
    try {
      const episode = await create("content/episodes", { series_id: series.id, title: "حلقة تنظيم الاختبارات" });
      const lessonTest = await create("tests", { series_id: series.id, episode_id: episode.id, title: "اختبار الحلقة التجريبي" });
      const seriesTest = await create("tests", { series_id: series.id, title: "اختبار السلسلة التجريبي" });
      const question = await create("tests/questions", { test_id: lessonTest.id, text: "ما معنى الإِخْلَاص في العمل؟", type: "true_false", correct: true });
      const otherQuestion = await create("tests/questions", { test_id: seriesTest.id, text: "الأمانة خلق حسن", type: "true_false", correct: true });

      await page.setViewportSize({ width: 390, height: 844 });
      await page.reload();
      await page.locator('.tab-btn[data-tab="tests"]').click();
      const branch = key => page.locator(`#testsList [data-test-key="${key}"]`);
      const stageBranch = branch(`stage:${stage.id}`);
      const subjectBranch = branch(`subject:${subject.stage_subject_id}`);
      const seriesBranch = branch(`series:${series.id}`);
      const lessonBranch = branch(`episode:${episode.id}`);
      const card = branch(`test:${lessonTest.id}`);
      const wholeSeriesCard = branch(`test:${seriesTest.id}`);
      const questionRow = card.locator("li", { hasText: "ما معنى" });
      await expect(stageBranch).toBeVisible();
      await expect(stageBranch).not.toHaveAttribute("open");
      await expect(questionRow).toBeHidden();
      for (const node of [stageBranch, subjectBranch, seriesBranch, lessonBranch, card]) {
        await node.locator(":scope > summary").click();
        await expect(node).toHaveAttribute("open", "");
      }
      await expect(questionRow).toBeVisible();
      await expect(wholeSeriesCard).toBeHidden();
      await expectNoHorizontalScroll(page);

      await stageBranch.locator(":scope > summary").click();
      const search = page.locator("#testSearch");
      await search.fill("اخلاص");
      await expect(questionRow).toBeVisible();
      await expect(wholeSeriesCard).toHaveAttribute("hidden", "");
      await expect(page.locator("#testSearchStatus")).toContainText("1 اختبار");
      await search.fill("الأمانة");
      await expect(wholeSeriesCard.locator("li", { hasText: "الأمانة" })).toBeVisible();
      await expect(card).toHaveAttribute("hidden", "");
      await search.fill("لا توجد نتيجة بهذه العبارة");
      await expect(page.locator("#testSearchStatus")).toContainText("مفيش نتايج");
      await search.fill("");
      await expect(stageBranch).not.toHaveAttribute("open");

      // الانتقال من عرض المحتوى بيفتح نفس الاختبار ومساره بالكامل.
      await page.locator('.tab-btn[data-tab="content-view"]').click();
      await page.locator("#treeSearch").fill(lessonTest.title);
      await page.locator(`[data-goto-tests="${lessonTest.id}"]`).click();
      await expect(questionRow).toBeVisible();
      await questionRow.locator(`[data-edit-question="${question.id}"]`).click();
      await page.locator("#editFields input").first().fill("ما معنى الإخلاص والصدق؟");
      await page.locator("#editForm").getByRole("button", { name: "حفظ التعديل" }).click();
      await expect(card.getByText("ما معنى الإخلاص والصدق؟", { exact: false })).toBeVisible();
      await expect(page.locator(`[data-del-question="${otherQuestion.id}"]`)).toHaveCount(1);
      await page.reload();
      await page.locator('.tab-btn[data-tab="tests"]').click();
      await expect(card.getByText("ما معنى الإخلاص والصدق؟", { exact: false })).toBeVisible();
      await page.evaluate(() => {
        Object.defineProperty(navigator, "share", { value: undefined });
        Object.defineProperty(navigator, "clipboard", { value: { writeText: async url => { window.copiedShareUrl = url; } } });
      });
      await card.getByRole("button", { name: `مشاركة الاختبار: ${lessonTest.title}`, exact: true }).click();
      expect(await page.evaluate(() => window.copiedShareUrl)).toBe(new URL(`/student.html#test/${lessonTest.id}`, page.url()).href);
      await expect(page.getByRole("alertdialog")).toContainText("اتنسخ رابط المشاركة");
      await page.getByRole("button", { name: "حسنًا" }).click();
    } finally {
      await request.delete(`/api/admin/content/series/${series.id}`, { headers });
    }
  });

  test("تقرير الإكسل بيتحمّل", async ({ page }) => {
    await page.locator('.tab-btn[data-tab="students"]').click();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: /Excel/ }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.xlsx$/);
  });

  test("إضافة مرحلة من الفورم وتظهر في عرض المحتوى", async ({ page }) => {
    const name = `مرحلة ${Date.now()}`;
    await page.locator("#stageName").fill(name);
    await page.locator("#formStage").getByRole("button", { name: "إضافة" }).click();
    await page.locator('.tab-btn[data-tab="content-view"]').click();
    await expect(page.locator("#tab-content-view")).toContainText(name);
  });

  test("حذف طالب بيطلب تأكيد أحمر، والإلغاء بيسيبه", async ({ page, request }) => {
    const s = await apiRegister(request, "طالب للحذف");
    await page.locator('.tab-btn[data-tab="students"]').click();
    const row = page.locator("tr", { hasText: s.email });
    await row.locator("[data-delstudent]").click();
    const box = page.getByRole("alertdialog");
    await expect(box).toContainText("حذف الطالب");
    await expect(box.getByRole("button", { name: "إلغاء" })).toBeFocused();
    await box.getByRole("button", { name: "إلغاء" }).click();
    await expect(row).toBeVisible();
    await row.locator("[data-delstudent]").click();
    await page.getByRole("alertdialog").getByRole("button", { name: "حذف" }).click();
    await expect(page.locator("tr", { hasText: s.email })).toHaveCount(0);
  });

  test("رجوع طالب لمرحلة خلّصها: تأكيدين، وبعدها بيعيدها من الأول", async ({ page, request }) => {
    const s = await apiRegister(request, "طالب هيعيد");
    // يخلّص التمهيدية من الـ API
    const token = await apiLogin(request, s.email, s.password);
    const headers = { Authorization: `Bearer ${token}` };
    const cur = await (await request.get("/api/curriculum", { headers })).json();
    const series = cur.stages[0].subjects[0].series[0];
    for (const e of series.episodes) await request.post("/api/progress/episode", { headers, data: { episode_id: e.id, listened: true } });
    for (const b of series.books) await request.post("/api/progress/book", { headers, data: { book_id: b.id, current_page: b.total_pages } });
    const adminToken = await apiLogin(request, "admin@rasokh.test", "admin123");
    const tests = await (await request.get("/api/admin/tests", { headers: { Authorization: `Bearer ${adminToken}` } })).json();
    const t = tests.find(x => x.id === series.tests[0].id);
    const answers = t.questions.map(q => ({ question_id: q.id, option_id: q.options.find(o => o.is_correct).id }));
    const passed = await (await request.post(`/api/tests/${t.id}/attempt`, { headers, data: { answers } })).json();
    expect(passed.advanced_to).toBe("الأولى");

    await page.locator('.tab-btn[data-tab="students"]').click();
    const select = page.locator("tr", { hasText: s.email }).locator("select.stage-select");
    await select.selectOption({ label: "التمهيدية" });
    const box = page.getByRole("alertdialog");
    await expect(box).toContainText("نقل الطالب");
    await box.getByRole("button", { name: "نقل" }).click();
    await expect(page.getByRole("alertdialog")).toContainText("إعادة المرحلة");
    await page.getByRole("alertdialog").getByRole("button", { name: "يعيدها من الأول" }).click();
    await expect(page.locator("tr", { hasText: s.email }).locator("select.stage-select")).toHaveValue(String(cur.stages[0].id));

    const after = await (await request.get("/api/curriculum", { headers })).json();
    const current = after.stages.find(x => x.status === "current");
    expect(current.name).toBe("التمهيدية");
    expect(current.progress.percent).toBe(0);
  });
});

test("عرض المحتوى: فتح وقفل كل مستوى بالسهم، والبحث بيفتح مكان النتيجة", async ({ page }) => {
  await page.locator('.tab-btn[data-tab="content-view"]').click();
  const stage = page.locator(".tree-stage").first();
  await stage.locator(":scope > .head .tree-toggle").click();
  await expect(stage).toHaveClass(/collapsed/);
  await expect(stage.locator(".tree-subject").first()).toBeHidden();
  await stage.locator(":scope > .head .tree-toggle").click();
  await expect(stage.locator(".tree-subject").first()).toBeVisible();

  await page.locator("#treeSearch").fill("سورة عبس");
  await expect(page.locator("#contentTree li", { hasText: "تفسير سورة عبس" })).toBeVisible();
  await expect(page.locator("#contentTree li", { hasText: "تفسير سورة النبأ" })).toBeHidden();
  await page.locator("#treeSearch").fill("كلمة مش موجودة خالص");
  await expect(page.locator("#treeNoResults")).toBeVisible();
  await page.locator("#treeSearch").fill("");
  await expect(page.locator("#treeNoResults")).toBeHidden();
});
