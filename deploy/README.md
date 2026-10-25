# تشغيل رسوخ v2 على السيرفر

كل الأوامر على سيرفر Oracle بعد الدخول بـ `SSH`. الموقع الحالي (`rusuokh.com`) يظل شغالًا كما هو طوال فترة التجربة، ولا يُعدَّل فيه شيء.

## قبل البدء (مرة واحدة)

1. **Resend** (إرسال البريد من `noreply@rusuokh.com`):
   - أنشئ حسابًا على resend.com ← `Domains` ← `Add Domain` ← `rusuokh.com`.
   - سيعطيك 3 سجلات `DNS` (`MX` و`TXT` لـ`SPF` و`TXT` لـ`DKIM`). أضفها في Cloudflare ← `rusuokh.com` ← `DNS` كما هي، مع جعل `Proxy` مطفأ (رمادي).
   - بعد ما يظهر الدومين `Verified` في Resend: `API Keys` ← `Create API Key` (صلاحية `Sending access`). احتفظ بالمفتاح، سيطلبه السكريبت.
   - يُفضّل إضافة سجل `DMARC`: نوع `TXT`، الاسم `_dmarc`، القيمة `v=DMARC1; p=none; rua=mailto:<بريدك>`.
2. **Turnstile** (اختياري، ضد التسجيل الآلي): Cloudflare ← `Turnstile` ← `Add widget` للدومين `rusuokh.com` و`beta.rusuokh.com`. ينفع تضيفه بعدين.

## تشغيل نسخة التجربة beta.rusuokh.com

```bash
curl -fsSL https://raw.githubusercontent.com/WayToAllah/Rushokh/v2/deploy/setup.sh | sudo bash -s beta
```

السكريبت سيسأل عن:
- `RESEND_API_KEY` (مطلوب).
- `EMAIL_ALLOWLIST`: نسخة التجربة فيها بيانات الطلاب الحقيقية، فلا ترسل بريدًا إلا للعناوين المكتوبة هنا (مثل بريدك وبريد العميل)، وأي رسالة لغيرهم تُسجَّل ولا تُرسل.
- مفاتيح Turnstile (اختيارية) وعنوان الرد على البريد (اختياري).

وهو يقوم بـ: تثبيت `PostgreSQL`، إنشاء قاعدة البيانات، أول بناء وتشغيل، نسخ بيانات الموقع الحالي (من غير تعديله)، تفعيل التحديث التلقائي والنسخ الاحتياطي اليومي، وإضافة `beta.rusuokh.com` لنفق Cloudflare الحالي.
لو طبع في الآخر سطر «Add one DNS record»، أضف السجل المكتوب في Cloudflare (`CNAME` باسم `beta`).

تشغيله مرة ثانية آمن: لا يعيد إنشاء قاعدة البيانات ولا الإعدادات.

## الاستخدام اليومي

| المطلوب | الأمر |
|---|---|
| حالة الموقع | `systemctl status rasokh-v2@beta` |
| سجل الموقع | `journalctl -u rasokh-v2@beta -n 100` |
| سجل التحديثات | `journalctl -u rasokh-v2-deploy@beta` |
| تحديث فوري (بدل انتظار دقيقتين) | `sudo systemctl start rasokh-v2-deploy@beta` |
| تعديل الإعدادات | `sudo nano /etc/rasokh/beta.env` ثم `sudo systemctl restart rasokh-v2@beta` |
| تحديث بيانات التجربة من الموقع الحالي | `sudo rasokh-v2-import-legacy beta --commit --force` |
| نسخة احتياطية الآن | `sudo rasokh-v2-backup beta` |

**التحديث التلقائي:** كل دقيقتين يتحقق من فرع `v2` على GitHub. لا ينزّل نسخة إلا بعد نجاح اختبارات GitHub (`CI`) عليها. يبني النسخة الجديدة والموقع شغال، ثم يأخذ نسخة احتياطية من قاعدة البيانات، ثم يحوّل إليها. لو الموقع لم يرد بعدها يرجع للنسخة السابقة وحده.

**النسخ الاحتياطي:** يوميًا 03:15 في `/var/backups/rasokh/beta` (آخر 14 يومًا)، وقبل كل تحديث (آخر 10).
للنسخ خارج السيرفر: أنشئ `/etc/rasokh/backup-hook.sh` (قابل للتنفيذ) يستقبل مسار الملف وينسخه (مثلًا بـ `rclone` إلى Google Drive).
الاسترجاع: `sudo -u postgres pg_restore --clean --if-exists -d rasokh_beta < الملف.dump`

## التحويل للموقع الأساسي (بعد موافقة العميل)

يُنفّذ في وقت هادئ، ويستغرق دقائق. الطلاب لا يلاحظون شيئًا: نفس البريد وكلمة المرور، والجلسات المفتوحة تنتقل تلقائيًا، والروابط القديمة تعمل.

1. ادمج `v2` في `main` على GitHub **بعد** إيقاف التحديث التلقائي للموقع القديم (حتى لا يحاول تنزيل الكود الجديد بطريقته القديمة):
   `sudo systemctl disable --now rasokh-auto-deploy.timer`
2. جهّز نسخة الإنتاج (تُبنى وتعمل على المنفذ 4200 دون أن تأخذ الدومين بعد):
   `curl -fsSL https://raw.githubusercontent.com/WayToAllah/Rushokh/main/deploy/setup.sh | sudo bash -s prod`
3. أوقف الموقع القديم (من هنا لا تُكتب بيانات جديدة فيه): `sudo systemctl stop rasokh`
4. انقل البيانات النهائية، وراجع التقرير (لا بد أن تكون كل الأسطر ✓):
   `sudo rasokh-v2-import-legacy prod` (تجربة) ثم `sudo rasokh-v2-import-legacy prod --commit`
5. حوّل الدومين: في `/etc/cloudflared/config.yml` غيّر `service` لسطري `rusuokh.com` و`www.rusuokh.com` من `http://localhost:4000` إلى `http://localhost:4200`، ثم `sudo systemctl restart cloudflared-rasokh`.
6. افتح `rusuokh.com` وادخل بحساب طالب وحساب المشرف. ثم: `sudo systemctl disable rasokh`.

**الرجوع لو حصلت مشكلة:** أعد `service` إلى `4000` في ملف النفق، ثم `sudo systemctl start rasokh` و`sudo systemctl restart cloudflared-rasokh`. (ما كُتب في النظام الجديد بعد التحويل لن يكون في القديم.)
