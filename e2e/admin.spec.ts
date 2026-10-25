import { expect, test } from "@playwright/test";
import { lastEmail, login, totp } from "./helpers";

test.describe.serial("the admin panel", () => {
  let secret = "";

  test("the owner can't enter the panel before enabling two-factor verification", async ({ page }) => {
    await login(page, "owner@rasokh.test");
    await expect(page).toHaveURL(/\/admin\/setup-2fa/);
    await expect(page.getByRole("heading", { name: "تفعيل التحقق بخطوتين" })).toBeVisible();
    await page.getByRole("textbox", { name: "كلمة المرور", exact: true }).fill("password123");
    await page.getByRole("button", { name: "متابعة" }).click();
    secret = (await page.locator("code").first().textContent())!.trim();
    await expect(page.getByText("رموز الاسترداد")).toBeVisible();
    await page.getByLabel("اكتب الرمز الظاهر في التطبيق").fill(totp(secret));
    await page.getByRole("button", { name: "تفعيل" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { name: /أهلًا/ })).toBeVisible();
  });

  test("logging in afterwards asks for the code", async ({ page }) => {
    await login(page, "owner@rasokh.test");
    await expect(page).toHaveURL(/\/login\/two-factor/);
    await page.getByLabel("الرمز من تطبيق المصادقة").fill(totp(secret));
    await page.getByRole("button", { name: "تحقق" }).click();
    await expect(page).toHaveURL(/\/admin$/);
  });

  test("new content stays hidden from students until published", async ({ page, browser }) => {
    await login(page, "owner@rasokh.test");
    await page.getByLabel("الرمز من تطبيق المصادقة").fill(totp(secret));
    await page.getByRole("button", { name: "تحقق" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await page.goto("/admin/content");
    await page.getByRole("link", { name: "التمهيدية" }).click();
    await page.getByRole("link", { name: /شرح العقيدة/ }).click();
    await page.getByRole("button", { name: "درس جديد" }).click();
    await page.getByLabel("عنوان الدرس").fill("درس جديد من الاختبار");
    await page.getByRole("button", { name: "إنشاء الدرس" }).click();
    await expect(page.getByText("أُنشئ الدرس كمسودة")).toBeVisible();
    const lessonUrl = page.url();
    const lessonId = lessonUrl.match(/lessons\/(\d+)/)![1];

    const student = await (await browser.newContext()).newPage();
    await login(student, "student@rasokh.test", "password123");
    await student.goto(`/learn/lessons/${lessonId}`);
    await expect(student.getByText("الصفحة غير موجودة")).toBeVisible();

    await page.getByRole("button", { name: "نشر" }).click();
    await expect(page.getByText("تم النشر")).toBeVisible();
    await student.goto(`/learn/lessons/${lessonId}`);
    await expect(student.getByRole("heading", { level: 1 })).toHaveText("درس جديد من الاختبار");
  });

  test("inviting a team member: an email with a link, and they choose their own password", async ({ page, browser }) => {
    await login(page, "owner@rasokh.test");
    await page.getByLabel("الرمز من تطبيق المصادقة").fill(totp(secret));
    await page.getByRole("button", { name: "تحقق" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await page.goto("/admin/team");
    await page.getByRole("button", { name: "دعوة عضو" }).click();
    await page.getByLabel("البريد الإلكتروني").fill("grader@rasokh.test");
    await page.getByLabel("الدور").selectOption("grader");
    await page.getByRole("button", { name: "إرسال الدعوة" }).click();
    await expect(page.getByText("أُرسلت الدعوة")).toBeVisible();

    const body = await lastEmail("grader@rasokh.test", "staffInvite");
    const link = body.match(/http:\/\/localhost:3100\/invite\/[A-Za-z0-9_-]+/)![0];
    const g = await (await browser.newContext()).newPage();
    await g.goto(link);
    await g.getByLabel("الاسم الكامل").fill("المصحح");
    await g.getByRole("textbox", { name: "كلمة المرور", exact: true }).fill("grader-password-1");
    await g.getByLabel("تأكيد كلمة المرور").fill("grader-password-1");
    await g.getByRole("button", { name: "قبول الدعوة" }).click();
    await expect(g).toHaveURL(/\/login/);
    await login(g, "grader@rasokh.test", "grader-password-1");
    await expect(g).toHaveURL(/\/admin\/setup-2fa/);
  });

  test("the admin sends a reset link and never sees the password", async ({ page }) => {
    await login(page, "owner@rasokh.test");
    await page.getByLabel("الرمز من تطبيق المصادقة").fill(totp(secret));
    await page.getByRole("button", { name: "تحقق" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await page.goto("/admin/students?q=student@rasokh.test");
    await page.getByRole("link", { name: "عبد الله محمد" }).click();
    await expect(page.getByLabel(/كلمة المرور/)).toHaveCount(0);
    await page.getByRole("button", { name: "إرسال رابط كلمة مرور" }).click();
    await page.getByRole("button", { name: "إرسال الرابط" }).click();
    await expect(page.getByText("أُرسل رابط إعادة التعيين")).toBeVisible();
    await page.goto("/admin/audit");
    await expect(page.getByText("أرسل رابط إعادة تعيين كلمة المرور")).toBeVisible();
  });
});
