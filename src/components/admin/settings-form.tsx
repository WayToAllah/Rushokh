"use client";
import { ActionForm } from "@/components/ui/action-form";
import { useActionState } from "react";
import { Checkbox, Field, FormAlert, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { saveSettingsAction } from "@/server/actions/settings";

type S = { lessonWatchThreshold: number; certificateSignatory: string; contactEmail: string; registrationOpen: boolean; discussionFullNames: boolean };

export function SettingsForm({ settings }: { settings: S }) {
  const [state, action] = useActionState(saveSettingsAction, null);
  const err = (k: string) => (state && !state.ok ? state.fieldErrors?.[k] : undefined);
  return (
    <ActionForm action={action} className="space-y-6" noValidate>
      {state && <FormAlert tone={state.ok ? "success" : "danger"}>{state.ok ? state.message : state.error}</FormAlert>}
      <fieldset className="space-y-4">
        <legend className="mb-2 font-bold text-ink">التسجيل والنقاش</legend>
        <Checkbox name="registrationOpen" defaultChecked={settings.registrationOpen} label="التسجيل مفتوح للطلاب الجدد" />
        <Checkbox
          name="discussionFullNames"
          defaultChecked={settings.discussionFullNames}
          label="إظهار الاسم الكامل للطلاب في النقاش (الافتراضي: الاسم الأول فقط)"
        />
      </fieldset>
      <fieldset className="space-y-4">
        <legend className="mb-2 font-bold text-ink">الدروس</legend>
        <Field
          label="نسبة المشاهدة المطلوبة قبل تعليم الدرس مسموعًا (%)"
          htmlFor="watch"
          error={err("lessonWatchThreshold")}
          hint="تُقاس من مشغّل يوتيوب وملفات الفيديو داخل الموقع فقط. 0 = بلا شرط. الموصى به 70."
        >
          <Input
            id="watch"
            name="lessonWatchThreshold"
            type="number"
            min={0}
            max={100}
            defaultValue={Math.round(settings.lessonWatchThreshold * 100)}
            className="max-w-32"
          />
        </Field>
      </fieldset>
      <fieldset className="space-y-4">
        <legend className="mb-2 font-bold text-ink">الشهادات والتواصل</legend>
        <Field label="جهة التوقيع على الشهادة" htmlFor="sign" error={err("certificateSignatory")}>
          <Input id="sign" name="certificateSignatory" defaultValue={settings.certificateSignatory} />
        </Field>
        <Field label="بريد التواصل" htmlFor="contact" optional error={err("contactEmail")} hint="يظهر في سياسة الخصوصية.">
          <Input id="contact" name="contactEmail" type="email" dir="ltr" className="text-start" defaultValue={settings.contactEmail} />
        </Field>
      </fieldset>
      <SubmitButton pendingText="جارٍ الحفظ...">حفظ الإعدادات</SubmitButton>
    </ActionForm>
  );
}
