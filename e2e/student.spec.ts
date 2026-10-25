import { expect, test } from "@playwright/test";
import { lastEmail, linkIn, login } from "./helpers";

test.describe("the student journey", () => {
  test("signup ← verification link ← first lesson ← test ← result", async ({ page }) => {
    const email = `e2e-${Date.now()}@student.test`;
    await page.goto("/register");
    await page.getByLabel("الاسم الكامل").fill("طالب الاختبار الآلي");
    await page.getByLabel("البريد الإلكتروني").fill(email);
    await page.getByLabel("النوع").selectOption("male");
    await page.getByRole("textbox", { name: "كلمة المرور", exact: true }).fill("password123");
    await page.getByLabel("تأكيد كلمة المرور").fill("password123");
    await page.getByRole("button", { name: "إنشاء الحساب" }).click();
    // Without agreeing to the policy the account isn't created
    await expect(page.getByText("يجب الموافقة على سياسة الخصوصية")).toBeVisible();
    await page.getByLabel(/أوافق على/).check();
    await page.getByRole("button", { name: "إنشاء الحساب" }).click();
    await expect(page.getByRole("heading", { name: "افتح بريدك" })).toBeVisible();

    // Login before verification is refused with a clear message
    await login(page, email);
    await expect(page.getByText("لم تؤكد بريدك بعد")).toBeVisible();

    const link = linkIn(await lastEmail(email, "verifyEmail"), /http:\/\/localhost:3100\/api\/auth\/verify-email\?token=[^\s)]+/);
    await page.goto(link);
    await expect(page.getByRole("heading", { name: "تم تأكيد بريدك" })).toBeVisible();
    await page.getByRole("link", { name: "ابدأ التعلم" }).click();
    await expect(page.getByRole("heading", { name: /السلام عليكم/ })).toBeVisible();

    await page.getByRole("link", { name: "ابدأ الدرس الأول" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("المجلس الأول");
    await page.getByRole("button", { name: "سمعت الدرس" }).click();
    await expect(page.getByText("بقي أن تجيب عن أسئلة الدرس")).toBeVisible();

    await page.getByRole("tab", { name: /أسئلة الدرس/ }).click();
    await page.getByRole("link", { name: /أسئلة المجلس الأول/ }).click();
    await page.getByRole("button", { name: "ابدأ الاختبار" }).click();
    await page.getByLabel("العمل بالعلم وتصحيح العبادة").check();
    await page.getByRole("radio", { name: "صح", exact: true }).check();
    await page.getByRole("textbox", { name: /إجابة السؤال/ }).fill("العمل");
    await expect(page.getByText("تم حفظ إجاباتك")).toBeVisible();
    await page.getByRole("button", { name: "تسليم الإجابات" }).click();
    await page.getByRole("button", { name: "تسليم الآن" }).click();
    await expect(page.getByRole("heading", { name: "أحسنت، نجحت في الاختبار" })).toBeVisible();
    await expect(page.getByText("100%")).toBeVisible();
  });

  test("the attempt is saved if the page closes, and resumes the same way", async ({ page }) => {
    await login(page, "student@rasokh.test");
    await expect(page).toHaveURL(/\/learn$/);
    await page.goto("/learn/curriculum");
    await page.getByRole("link", { name: /شرح العقيدة/ }).first().click();
    await page.getByRole("link", { name: /الاختبار الختامي/ }).click();
    await page.getByRole("button", { name: "ابدأ الاختبار" }).click();
    await page.getByLabel("معرفة الله وتوحيده").check();
    await expect(page.getByText("تم حفظ إجاباتك")).toBeVisible();
    const url = page.url();
    await page.goto("/learn");
    await page.goto(url);
    await expect(page.getByLabel("معرفة الله وتوحيده")).toBeChecked();
  });

  test("forgot password ← link ← new password ← login", async ({ page }) => {
    await page.goto("/forgot-password");
    await page.getByLabel("البريد الإلكتروني").fill("reset@rasokh.test");
    await page.getByRole("button", { name: "أرسل رابط إعادة التعيين" }).click();
    await expect(page.getByText("إن كان هذا البريد مسجلًا")).toBeVisible();
    const link = linkIn(await lastEmail("reset@rasokh.test", "resetPassword"), /http:\/\/localhost:3100\/api\/auth\/reset-password\/[^\s)]+/);
    await page.goto(link);
    await page.getByLabel("كلمة المرور الجديدة").fill("a-new-password-1");
    await page.getByLabel("تأكيد كلمة المرور").fill("a-new-password-1");
    await page.getByRole("button", { name: "حفظ كلمة المرور" }).click();
    await expect(page.getByText("تم تعيين كلمة المرور الجديدة")).toBeVisible();
    await login(page, "reset@rasokh.test", "a-new-password-1");
    await expect(page).toHaveURL(/\/learn$/);
    // The same link doesn't work a second time
    await page.goto(link);
    await expect(page.getByText("الرابط غير صالح أو انتهت مدته")).toBeVisible();
  });

  test("a wrong password doesn't reveal whether the email exists", async ({ page }) => {
    await login(page, "student@rasokh.test", "wrong-password");
    const msg = await page.getByRole("alert").filter({ hasText: "غير صحيحة" }).textContent();
    await login(page, "nobody@rasokh.test", "wrong-password");
    await expect(page.getByRole("alert").filter({ hasText: "غير صحيحة" })).toHaveText(msg!);
  });
});
