import { Cta, EmailLayout, FallbackLink, P } from "./layout";

/**
 * All site emails. Each template returns a subject and content. Wording is in Modern Standard Arabic.
 * Rule: no text typed by someone other than the email owner is placed in the message body (so the site can't be used to send messages to others).
 */

type Rendered = { subject: string; element: React.ReactElement };

const greet = (name?: string | null) => (name ? `السلام عليكم ${name}،` : "السلام عليكم،");

export const templates = {
  // No name here: whoever registers might not own the email, and we don't send text they wrote to someone else's inbox
  verifyEmail: ({ url }: { url: string }): Rendered => ({
    subject: "تأكيد بريدك الإلكتروني في رسوخ",
    element: (
      <EmailLayout preview="خطوة واحدة لتفعيل حسابك" title="تأكيد البريد الإلكتروني">
        <P>{greet()}</P>
        <P>شكرًا لتسجيلك في رسوخ. اضغط الزر التالي لتأكيد بريدك وتفعيل حسابك.</P>
        <Cta href={url}>تأكيد البريد</Cta>
        <P muted>الرابط صالح لمدة ساعة واحدة. إن لم تُنشئ حسابًا في رسوخ فتجاهل هذه الرسالة.</P>
        <FallbackLink href={url} />
      </EmailLayout>
    ),
  }),

  resetPassword: ({ name, url }: { name: string; url: string }): Rendered => ({
    subject: "إعادة تعيين كلمة المرور في رسوخ",
    element: (
      <EmailLayout preview="رابط إعادة تعيين كلمة المرور" title="إعادة تعيين كلمة المرور">
        <P>{greet(name)}</P>
        <P>وصلنا طلب لإعادة تعيين كلمة مرور حسابك. اضغط الزر التالي لاختيار كلمة مرور جديدة.</P>
        <Cta href={url}>تعيين كلمة مرور جديدة</Cta>
        <P muted>
          الرابط صالح لمدة 30 دقيقة ويُستخدم مرة واحدة. إن لم تطلب ذلك فتجاهل الرسالة، وستبقى كلمة مرورك كما هي.
        </P>
        <FallbackLink href={url} />
      </EmailLayout>
    ),
  }),

  passwordChanged: ({ name, url }: { name: string; url: string }): Rendered => ({
    subject: "تم تغيير كلمة المرور لحسابك في رسوخ",
    element: (
      <EmailLayout preview="تنبيه أمني" title="تم تغيير كلمة المرور">
        <P>{greet(name)}</P>
        <P>تم تغيير كلمة مرور حسابك في رسوخ للتو، وسُجّل خروجك من جميع الأجهزة الأخرى.</P>
        <P>إن لم تكن أنت من فعل ذلك، فأعد تعيين كلمة المرور فورًا من الرابط التالي:</P>
        <Cta href={url}>تأمين حسابي</Cta>
      </EmailLayout>
    ),
  }),

  existingAccountSignup: ({ name, loginUrl, resetUrl }: { name: string; loginUrl: string; resetUrl: string }): Rendered => ({
    subject: "محاولة تسجيل جديدة ببريدك في رسوخ",
    element: (
      <EmailLayout preview="لديك حساب بالفعل" title="لديك حساب بالفعل">
        <P>{greet(name)}</P>
        <P>حاول أحدهم إنشاء حساب جديد في رسوخ بهذا البريد، لكن لديك حساب مسجّل به بالفعل.</P>
        <P>إن كنت أنت، فيمكنك الدخول مباشرة، أو إعادة تعيين كلمة المرور إن نسيتها.</P>
        <Cta href={loginUrl}>تسجيل الدخول</Cta>
        <P muted>
          نسيت كلمة المرور؟ <a href={resetUrl}>أعد تعيينها من هنا</a>. وإن لم تكن أنت فلا حاجة لأي إجراء.
        </P>
      </EmailLayout>
    ),
  }),

  staffInvite: ({ roleLabel, url }: { roleLabel: string; url: string }): Rendered => ({
    subject: "دعوة للانضمام إلى فريق رسوخ",
    element: (
      <EmailLayout preview={`دعوة بصفة ${roleLabel}`} title="دعوة للانضمام إلى الفريق">
        <P>{greet()}</P>
        <P>
          تمت دعوتك للانضمام إلى فريق إدارة منصة رسوخ بصفة <strong>{roleLabel}</strong>.
        </P>
        <Cta href={url}>قبول الدعوة</Cta>
        <P muted>الدعوة صالحة لمدة 7 أيام. إن لم تكن تتوقعها فتجاهل هذه الرسالة.</P>
        <FallbackLink href={url} />
      </EmailLayout>
    ),
  }),

  essayGraded: ({ name, testTitle, url }: { name: string; testTitle: string; url: string }): Rendered => ({
    subject: `نتيجة ${testTitle} صدرت`,
    element: (
      <EmailLayout preview="تم تصحيح إجاباتك" title="صدرت نتيجتك">
        <P>{greet(name)}</P>
        <P>
          انتهى المصحح من تصحيح إجاباتك في <strong>{testTitle}</strong>.
        </P>
        <Cta href={url}>عرض النتيجة</Cta>
      </EmailLayout>
    ),
  }),

  commentReply: ({ name, lessonTitle, url }: { name: string; lessonTitle: string; url: string }): Rendered => ({
    subject: `رد جديد على سؤالك في ${lessonTitle}`,
    element: (
      <EmailLayout preview="وصلك رد جديد" title="رد جديد على مشاركتك">
        <P>{greet(name)}</P>
        <P>
          وصل رد جديد على مشاركتك في نقاش درس <strong>{lessonTitle}</strong>.
        </P>
        <Cta href={url}>عرض الرد</Cta>
        <P muted>يمكنك إيقاف هذه الرسائل من إعدادات حسابك.</P>
      </EmailLayout>
    ),
  }),

  stageCompleted: ({ name, stageTitle, url }: { name: string; stageTitle: string; url: string }): Rendered => ({
    subject: `مبارك! أتممت مرحلة ${stageTitle}`,
    element: (
      <EmailLayout preview="شهادتك جاهزة" title={`أتممت مرحلة ${stageTitle}`}>
        <P>{greet(name)}</P>
        <P>بارك الله فيك على إتمام جميع متطلبات المرحلة. شهادتك جاهزة الآن، ويمكنك طباعتها أو مشاركة رابط التحقق منها.</P>
        <Cta href={url}>عرض الشهادة</Cta>
      </EmailLayout>
    ),
  }),

  accountDeleted: ({ name }: { name: string }): Rendered => ({
    subject: "تم حذف حسابك في رسوخ",
    element: (
      <EmailLayout preview="تأكيد حذف الحساب" title="تم حذف حسابك">
        <P>{greet(name)}</P>
        <P>تم حذف حسابك وبياناتك الشخصية من منصة رسوخ بناءً على طلبك. نسأل الله لك التوفيق.</P>
      </EmailLayout>
    ),
  }),
} as const;

export type TemplateName = keyof typeof templates;
