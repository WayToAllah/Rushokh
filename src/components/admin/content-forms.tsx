"use client";
import { ActionForm } from "@/components/ui/action-form";
import { createContext, useActionState, useContext, useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Checkbox, Field, FormAlert, Input, Select, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { embedFor } from "@/lib/media";
import {
  createTestAction,
  linkSubjectAction,
  saveBookAction,
  saveLessonAction,
  saveSeriesAction,
  saveStageAction,
  saveSubjectAction,
  saveTestSettingsAction,
  type FormState,
} from "@/server/actions/content";

type Action = (s: FormState, f: FormData) => Promise<FormState>;
const err = (s: FormState, k: string) => (s && !s.ok ? s.fieldErrors?.[k] : undefined);

/** Closing the dialog that contains the form (if any) after a successful save */
const CloseDialog = createContext<(() => void) | null>(null);

/** A shared form: shows a toast on success, the error at the top, and field errors under each field */
function useForm(action: Action, onSuccess?: () => void) {
  const [state, formAction] = useActionState(action, null);
  const close = useContext(CloseDialog);
  useEffect(() => {
    if (state?.ok) {
      toast.success(state.message ?? "تم الحفظ.");
      (onSuccess ?? close)?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return { state, formAction };
}

function FormShell({ state, children, action, submit }: { state: FormState; children: ReactNode; action: (f: FormData) => void; submit: string }) {
  return (
    <ActionForm action={action} className="space-y-4" noValidate>
      {state && !state.ok && <FormAlert>{state.error}</FormAlert>}
      {children}
      <SubmitButton pendingText="جارٍ الحفظ...">{submit}</SubmitButton>
    </ActionForm>
  );
}

/** A button that opens a dialog with a form, and closes it on success */
export function FormDialogButton({
  label,
  title,
  variant = "primary",
  size = "md",
  children,
}: {
  label: ReactNode;
  title: string;
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md";
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title={title}
      trigger={
        <Button variant={variant} size={size}>
          {label}
        </Button>
      }
    >
      <CloseDialog.Provider value={() => setOpen(false)}>{open && children}</CloseDialog.Provider>
    </Dialog>
  );
}

export function StageForm({ stage, onDone }: { stage?: { id: number; title: string; description: string | null }; onDone?: () => void }) {
  const { state, formAction } = useForm(saveStageAction, onDone);
  return (
    <FormShell state={state} action={formAction} submit={stage ? "حفظ" : "إنشاء المرحلة"}>
      {stage && <input type="hidden" name="id" value={stage.id} />}
      <Field label="اسم المرحلة" htmlFor="st-title" error={err(state, "title")} hint="يظهر للطالب بصيغة «مرحلة ...»، فاكتب «الأولى» لا «المرحلة الأولى».">
        <Input id="st-title" name="title" defaultValue={stage?.title} required />
      </Field>
      <Field label="وصف مختصر" htmlFor="st-desc" optional error={err(state, "description")}>
        <Textarea id="st-desc" name="description" defaultValue={stage?.description ?? ""} rows={3} />
      </Field>
    </FormShell>
  );
}

export function SubjectForm({ subject, onDone }: { subject?: { id: number; title: string; description: string | null }; onDone?: () => void }) {
  const { state, formAction } = useForm(saveSubjectAction, onDone);
  return (
    <FormShell state={state} action={formAction} submit={subject ? "حفظ" : "إنشاء القسم"}>
      {subject && <input type="hidden" name="id" value={subject.id} />}
      <Field label="اسم القسم (الفن)" htmlFor="su-title" error={err(state, "title")} hint="مثل: العقيدة، الفقه، الحديث.">
        <Input id="su-title" name="title" defaultValue={subject?.title} required />
      </Field>
      <Field label="وصف" htmlFor="su-desc" optional error={err(state, "description")}>
        <Textarea id="su-desc" name="description" defaultValue={subject?.description ?? ""} rows={2} />
      </Field>
    </FormShell>
  );
}

export function LinkSubjectForm({ stageId, subjects, onDone }: { stageId: number; subjects: { id: number; title: string }[]; onDone?: () => void }) {
  const { state, formAction } = useForm(linkSubjectAction, onDone);
  return (
    <FormShell state={state} action={formAction} submit="إضافة للمرحلة">
      <input type="hidden" name="stageId" value={stageId} />
      <Field label="القسم" htmlFor="ls-subject" error={err(state, "subjectId")} hint="لإنشاء قسم جديد افتح صفحة الأقسام.">
        <Select id="ls-subject" name="subjectId" defaultValue="" required>
          <option value="" disabled>
            اختر
          </option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </Select>
      </Field>
    </FormShell>
  );
}

export function SeriesForm({
  stageSubjectId,
  series,
  onDone,
}: {
  stageSubjectId?: number;
  series?: { id: number; title: string; description: string | null; playlistUrl: string | null };
  onDone?: () => void;
}) {
  const { state, formAction } = useForm(saveSeriesAction, onDone);
  return (
    <FormShell state={state} action={formAction} submit={series ? "حفظ" : "إنشاء السلسلة"}>
      {series ? <input type="hidden" name="id" value={series.id} /> : <input type="hidden" name="stageSubjectId" value={stageSubjectId} />}
      <Field label="اسم السلسلة" htmlFor="se-title" error={err(state, "title")}>
        <Input id="se-title" name="title" defaultValue={series?.title} required />
      </Field>
      <Field label="وصف" htmlFor="se-desc" optional error={err(state, "description")}>
        <Textarea id="se-desc" name="description" defaultValue={series?.description ?? ""} rows={2} />
      </Field>
      <Field label="رابط قائمة التشغيل" htmlFor="se-url" optional hint="رابط قائمة تشغيل يوتيوب للسلسلة كاملة." error={err(state, "playlistUrl")}>
        <Input id="se-url" name="playlistUrl" type="url" dir="ltr" className="text-start" defaultValue={series?.playlistUrl ?? ""} placeholder="https://" />
      </Field>
    </FormShell>
  );
}

const MEDIA_LABEL = {
  youtube: "يوتيوب — يُعرض داخل الموقع وتُقاس مدة المشاهدة",
  iframe: "يُعرض داخل الموقع",
  video: "ملف فيديو — يُعرض داخل الموقع وتُقاس المشاهدة",
  audio: "ملف صوتي — يُعرض داخل الموقع وتُقاس المشاهدة",
};

export function LessonForm({
  seriesId,
  lesson,
  onDone,
}: {
  seriesId?: number;
  lesson?: { id: number; title: string; videoUrl: string | null; durationSeconds: number | null; summary: string | null; summaryFileUrl: string | null };
  onDone?: () => void;
}) {
  const { state, formAction } = useForm(saveLessonAction, onDone);
  const [video, setVideo] = useState(lesson?.videoUrl ?? "");
  const media = video ? embedFor(video) : null;
  return (
    <FormShell state={state} action={formAction} submit={lesson ? "حفظ الدرس" : "إنشاء الدرس"}>
      {lesson ? <input type="hidden" name="id" value={lesson.id} /> : <input type="hidden" name="seriesId" value={seriesId} />}
      <Field label="عنوان الدرس" htmlFor="le-title" error={err(state, "title")}>
        <Input id="le-title" name="title" defaultValue={lesson?.title} required />
      </Field>
      <Field
        label="رابط التسجيل"
        htmlFor="le-video"
        optional
        error={err(state, "videoUrl")}
        hint={
          video
            ? media
              ? `✓ ${MEDIA_LABEL[media.kind]}`
              : "سيُفتح في نافذة خارجية، ولا يمكن قياس المشاهدة."
            : "يوتيوب، فيميو، Google Drive، أو رابط ملف فيديو/صوت."
        }
      >
        <Input
          id="le-video"
          name="videoUrl"
          type="url"
          dir="ltr"
          className="text-start"
          value={video}
          onChange={(e) => setVideo(e.target.value)}
          placeholder="https://"
        />
      </Field>
      <Field
        label="المدة بالدقائق"
        htmlFor="le-dur"
        optional
        error={err(state, "durationMinutes")}
        hint="تُحسب تلقائيًا من يوتيوب عند أول مشاهدة إن تركتها فارغة."
      >
        <Input
          id="le-dur"
          name="durationMinutes"
          type="number"
          inputMode="numeric"
          min={1}
          defaultValue={lesson?.durationSeconds ? Math.round(lesson.durationSeconds / 60) : ""}
          className="max-w-32"
        />
      </Field>
      <Field label="ملخص الدرس" htmlFor="le-sum" optional error={err(state, "summary")}>
        <Textarea id="le-sum" name="summary" defaultValue={lesson?.summary ?? ""} rows={8} />
      </Field>
      <Field label="رابط ملف الملخص" htmlFor="le-sumurl" optional error={err(state, "summaryFileUrl")}>
        <Input
          id="le-sumurl"
          name="summaryFileUrl"
          type="url"
          dir="ltr"
          className="text-start"
          defaultValue={lesson?.summaryFileUrl ?? ""}
          placeholder="https://"
        />
      </Field>
    </FormShell>
  );
}

export function BookForm({
  seriesId,
  book,
  onDone,
}: {
  seriesId?: number;
  book?: { id: number; title: string; author: string | null; fileUrl: string | null; totalPages: number };
  onDone?: () => void;
}) {
  const { state, formAction } = useForm(saveBookAction, onDone);
  return (
    <FormShell state={state} action={formAction} submit={book ? "حفظ" : "إضافة الكتاب"}>
      {book ? <input type="hidden" name="id" value={book.id} /> : <input type="hidden" name="seriesId" value={seriesId} />}
      <Field label="اسم الكتاب" htmlFor="bk-title" error={err(state, "title")}>
        <Input id="bk-title" name="title" defaultValue={book?.title} required />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="المؤلف" htmlFor="bk-author" optional error={err(state, "author")}>
          <Input id="bk-author" name="author" defaultValue={book?.author ?? ""} />
        </Field>
        <Field label="عدد الصفحات" htmlFor="bk-pages" error={err(state, "totalPages")}>
          <Input id="bk-pages" name="totalPages" type="number" inputMode="numeric" min={0} defaultValue={book?.totalPages ?? ""} required />
        </Field>
      </div>
      <Field label="رابط الملف" htmlFor="bk-url" optional error={err(state, "fileUrl")}>
        <Input id="bk-url" name="fileUrl" type="url" dir="ltr" className="text-start" defaultValue={book?.fileUrl ?? ""} placeholder="https://" />
      </Field>
    </FormShell>
  );
}

export function CreateTestForm({ seriesId, lessonId, defaultTitle }: { seriesId: number; lessonId?: number; defaultTitle: string }) {
  const { state, formAction } = useForm(createTestAction);
  return (
    <FormShell state={state} action={formAction} submit="إنشاء الاختبار">
      <input type="hidden" name="seriesId" value={seriesId} />
      {lessonId && <input type="hidden" name="lessonId" value={lessonId} />}
      <Field label="عنوان الاختبار" htmlFor="ts-title" error={err(state, "title")}>
        <Input id="ts-title" name="title" defaultValue={defaultTitle} required />
      </Field>
    </FormShell>
  );
}

type TestSettings = {
  id: number;
  title: string;
  instructions: string | null;
  passPercent: number;
  maxAttempts: number | null;
  cooldownMinutes: number;
  timeLimitMinutes: number | null;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  feedbackMode: "score_only" | "after_pass" | "full";
};

export function TestSettingsForm({ test }: { test: TestSettings }) {
  const { state, formAction } = useForm(saveTestSettingsAction);
  return (
    <FormShell state={state} action={formAction} submit="حفظ الإعدادات">
      <input type="hidden" name="id" value={test.id} />
      <Field label="عنوان الاختبار" htmlFor="t-title" error={err(state, "title")}>
        <Input id="t-title" name="title" defaultValue={test.title} required />
      </Field>
      <Field label="تعليمات للطالب" htmlFor="t-ins" optional error={err(state, "instructions")}>
        <Textarea id="t-ins" name="instructions" defaultValue={test.instructions ?? ""} rows={2} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="نسبة النجاح %" htmlFor="t-pass" error={err(state, "passPercent")}>
          <Input id="t-pass" name="passPercent" type="number" min={1} max={100} defaultValue={test.passPercent} />
        </Field>
        <Field label="أقصى عدد محاولات" htmlFor="t-max" optional hint="فارغ = غير محدود" error={err(state, "maxAttempts")}>
          <Input id="t-max" name="maxAttempts" type="number" min={1} defaultValue={test.maxAttempts ?? ""} />
        </Field>
        <Field label="الانتظار بعد الرسوب (دقائق)" htmlFor="t-cool" hint="0 = يعيد فورًا" error={err(state, "cooldownMinutes")}>
          <Input id="t-cool" name="cooldownMinutes" type="number" min={0} defaultValue={test.cooldownMinutes} />
        </Field>
        <Field label="مدة الاختبار (دقائق)" htmlFor="t-time" optional hint="فارغ = بلا وقت" error={err(state, "timeLimitMinutes")}>
          <Input id="t-time" name="timeLimitMinutes" type="number" min={1} defaultValue={test.timeLimitMinutes ?? ""} />
        </Field>
      </div>
      <Field label="ما يراه الطالب بعد التسليم" htmlFor="t-fb" error={err(state, "feedbackMode")}>
        <Select id="t-fb" name="feedbackMode" defaultValue={test.feedbackMode}>
          <option value="after_pass">الدرجة فقط، والتصحيح التفصيلي بعد النجاح (موصى به)</option>
          <option value="score_only">الدرجة فقط دائمًا</option>
          <option value="full">التصحيح التفصيلي مع الإجابات الصحيحة فورًا (للتدريب)</option>
        </Select>
      </Field>
      <div className="space-y-2">
        <Checkbox name="shuffleQuestions" defaultChecked={test.shuffleQuestions} label="ترتيب الأسئلة عشوائيًا لكل محاولة" />
        <Checkbox name="shuffleOptions" defaultChecked={test.shuffleOptions} label="ترتيب خيارات الاختيار من متعدد عشوائيًا" />
      </div>
    </FormShell>
  );
}
