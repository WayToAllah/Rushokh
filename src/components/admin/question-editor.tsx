"use client";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2, X } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/dialog";
import { Field, FormAlert, Input, Select, Textarea } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/cn";
import { archiveQuestionAction, moveQuestionAction, saveQuestionAction } from "@/server/actions/content";

type QType = "mcq" | "true_false" | "fill" | "essay";
export type EditableQuestion = {
  id: number;
  type: QType;
  prompt: string;
  points: number;
  explanation: string | null;
  acceptedAnswers: string[] | null;
  modelAnswer: string | null;
  options: { id: number; text: string; isCorrect: boolean }[];
  answered: number;
  correctRate: number | null;
};

const TYPE_LABEL: Record<QType, string> = { mcq: "اختيار من متعدد", true_false: "صح أو خطأ", fill: "أكمل", essay: "مقالي" };

type Draft = {
  type: QType;
  prompt: string;
  points: number;
  explanation: string;
  accepted: string;
  modelAnswer: string;
  options: { id?: number; text: string; isCorrect: boolean }[];
  tfAnswer: "صح" | "خطأ";
};

const emptyDraft = (type: QType = "mcq"): Draft => ({
  type,
  prompt: "",
  points: 1,
  explanation: "",
  accepted: "",
  modelAnswer: "",
  options: [
    { text: "", isCorrect: true },
    { text: "", isCorrect: false },
    { text: "", isCorrect: false },
  ],
  tfAnswer: "صح",
});

const toDraft = (q: EditableQuestion): Draft => ({
  type: q.type,
  prompt: q.prompt,
  points: q.points,
  explanation: q.explanation ?? "",
  accepted: (q.acceptedAnswers ?? []).join("\n"),
  modelAnswer: q.modelAnswer ?? "",
  options: q.type === "mcq" ? q.options.map((o) => ({ id: o.id, text: o.text, isCorrect: o.isCorrect })) : emptyDraft().options,
  tfAnswer: q.type === "true_false" && q.options.find((o) => o.isCorrect)?.text === "خطأ" ? "خطأ" : "صح",
});

function QuestionForm({ testId, question, onDone }: { testId: number; question?: EditableQuestion; onDone: () => void }) {
  const [d, setD] = useState<Draft>(question ? toDraft(question) : emptyDraft());
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (patch: Partial<Draft>) => setD((p) => ({ ...p, ...patch }));

  const submit = () =>
    start(async () => {
      const options =
        d.type === "mcq"
          ? d.options
          : d.type === "true_false"
            ? [
                { id: question?.options.find((o) => o.text === "صح")?.id, text: "صح", isCorrect: d.tfAnswer === "صح" },
                { id: question?.options.find((o) => o.text === "خطأ")?.id, text: "خطأ", isCorrect: d.tfAnswer === "خطأ" },
              ]
            : [];
      const r = await saveQuestionAction({
        testId,
        questionId: question?.id,
        question: {
          type: d.type,
          prompt: d.prompt,
          points: d.points,
          explanation: d.explanation || null,
          acceptedAnswers: d.type === "fill" ? d.accepted.split("\n") : null,
          modelAnswer: d.type === "essay" ? d.modelAnswer || null : null,
          options: options.map((o) => (o.id ? o : { text: o.text, isCorrect: o.isCorrect })),
        },
      });
      if (!r.ok) return setError(r.error);
      toast.success(r.message ?? "تم الحفظ.");
      onDone();
    });

  return (
    <div className="space-y-4 rounded-[var(--radius-lg)] border-2 border-brand-100 bg-surface p-5">
      {error && <FormAlert>{error}</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
        <Field label="نوع السؤال" htmlFor="q-type">
          <Select id="q-type" value={d.type} onChange={(e) => set({ type: e.target.value as QType })}>
            {Object.entries(TYPE_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="الدرجة" htmlFor="q-points">
          <Input id="q-points" type="number" min={1} max={100} value={d.points} onChange={(e) => set({ points: Number(e.target.value) || 1 })} />
        </Field>
      </div>
      <Field label="نص السؤال" htmlFor="q-prompt">
        <Textarea id="q-prompt" value={d.prompt} onChange={(e) => set({ prompt: e.target.value })} rows={2} autoFocus />
      </Field>

      {d.type === "mcq" && (
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">الخيارات (حدد الصحيح)</legend>
          <div className="space-y-2">
            {d.options.map((o, i) => (
              <div key={i} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="correct"
                  checked={o.isCorrect}
                  onChange={() => set({ options: d.options.map((x, j) => ({ ...x, isCorrect: i === j })) })}
                  className="h-4 w-4 accent-[var(--color-success)]"
                  aria-label={`الخيار ${i + 1} هو الصحيح`}
                />
                <Input
                  value={o.text}
                  onChange={(e) => set({ options: d.options.map((x, j) => (i === j ? { ...x, text: e.target.value } : x)) })}
                  placeholder={`الخيار ${i + 1}`}
                  className={cn("h-10", o.isCorrect && "border-success")}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="حذف الخيار"
                  disabled={d.options.length <= 2}
                  onClick={() =>
                    set({ options: d.options.filter((_, j) => j !== i).map((x, j, arr) => (arr.some((y) => y.isCorrect) ? x : { ...x, isCorrect: j === 0 })) })
                  }
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
          {d.options.length < 6 && (
            <Button variant="ghost" size="sm" className="mt-2" onClick={() => set({ options: [...d.options, { text: "", isCorrect: false }] })}>
              <Plus className="h-4 w-4" /> خيار آخر
            </Button>
          )}
        </fieldset>
      )}
      {d.type === "true_false" && (
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">الإجابة الصحيحة</legend>
          <div className="flex gap-2">
            {(["صح", "خطأ"] as const).map((v) => (
              <label
                key={v}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-md border px-4 py-2 text-sm",
                  d.tfAnswer === v ? "border-success bg-success-100" : "border-line",
                )}
              >
                <input type="radio" checked={d.tfAnswer === v} onChange={() => set({ tfAnswer: v })} className="accent-[var(--color-success)]" />
                {v}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {d.type === "fill" && (
        <Field label="الإجابات المقبولة (كل إجابة في سطر)" htmlFor="q-acc" hint="تُقارن بعد تجاهل التشكيل والهمزات والتاء المربوطة، فلا حاجة لكتابة كل الصيغ.">
          <Textarea id="q-acc" value={d.accepted} onChange={(e) => set({ accepted: e.target.value })} rows={3} />
        </Field>
      )}
      {d.type === "essay" && (
        <Field label="الإجابة النموذجية (للمصحح فقط)" htmlFor="q-model" optional>
          <Textarea id="q-model" value={d.modelAnswer} onChange={(e) => set({ modelAnswer: e.target.value })} rows={3} />
        </Field>
      )}
      {d.type !== "essay" && (
        <Field label="شرح الإجابة" htmlFor="q-exp" optional hint="يظهر للطالب بحسب إعداد الاختبار (بعد النجاح غالبًا).">
          <Textarea id="q-exp" value={d.explanation} onChange={(e) => set({ explanation: e.target.value })} rows={2} />
        </Field>
      )}
      <div className="flex gap-2">
        <Button onClick={submit} disabled={pending}>
          {pending && <Spinner />}
          {question ? "حفظ السؤال" : "إضافة السؤال"}
        </Button>
        <Button variant="ghost" onClick={onDone} disabled={pending}>
          إلغاء
        </Button>
      </div>
    </div>
  );
}

export function QuestionList({ testId, questions, hasAttempts }: { testId: number; questions: EditableQuestion[]; hasAttempts: boolean }) {
  const [editing, setEditing] = useState<number | "new" | null>(questions.length ? null : "new");
  const [pending, start] = useTransition();
  return (
    <div className="space-y-3">
      {hasAttempts && (
        <FormAlert tone="info">أدّى طلاب هذا الاختبار. تعديل الأسئلة يسري على المحاولات القادمة فقط، وتبقى المحاولات السابقة بنتائجها.</FormAlert>
      )}
      <ol className="space-y-3">
        {questions.map((q, i) =>
          editing === q.id ? (
            <li key={q.id}>
              <QuestionForm testId={testId} question={q} onDone={() => setEditing(null)} />
            </li>
          ) : (
            <li key={q.id} className="rounded-[var(--radius-lg)] border border-line bg-surface p-4">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 font-semibold tabular-nums text-ink-faint">{i + 1}.</span>
                <div className="min-w-0 flex-1">
                  <p className="whitespace-pre-wrap font-medium leading-7 text-ink">{q.prompt}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-faint">
                    <Badge>{TYPE_LABEL[q.type]}</Badge>
                    <span>{q.points === 1 ? "درجة واحدة" : `${q.points} درجات`}</span>
                    {q.correctRate != null && (
                      <span className={q.correctRate < 40 ? "font-semibold text-danger" : ""}>
                        أجاب صحيحًا {q.correctRate}% من {q.answered}
                      </span>
                    )}
                  </div>
                  {q.type === "mcq" && (
                    <ul className="mt-2 space-y-0.5 text-sm">
                      {q.options.map((o) => (
                        <li key={o.id} className={o.isCorrect ? "font-medium text-success" : "text-ink-soft"}>
                          {o.isCorrect ? "✓ " : "• "}
                          {o.text}
                        </li>
                      ))}
                    </ul>
                  )}
                  {q.type === "true_false" && <p className="mt-2 text-sm text-success">✓ {q.options.find((o) => o.isCorrect)?.text}</p>}
                  {q.type === "fill" && <p className="mt-2 text-sm text-success">✓ {(q.acceptedAnswers ?? []).join(" / ")}</p>}
                </div>
                <div className="flex shrink-0 items-center">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="لأعلى"
                    disabled={pending || i === 0}
                    onClick={() => start(async () => void (await moveQuestionAction({ questionId: q.id, dir: "up" })))}
                  >
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="لأسفل"
                    disabled={pending || i === questions.length - 1}
                    onClick={() => start(async () => void (await moveQuestionAction({ questionId: q.id, dir: "down" })))}
                  >
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" aria-label="تعديل" onClick={() => setEditing(q.id)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <ConfirmButton
                    title="حذف السؤال"
                    description="لن يظهر في المحاولات القادمة، وتبقى المحاولات السابقة كما هي."
                    confirmText="حذف"
                    variant="ghost"
                    size="icon"
                    onConfirm={async () => {
                      const r = await archiveQuestionAction({ questionId: q.id });
                      if (!r.ok) toast.error(r.error);
                    }}
                  >
                    <Trash2 className="h-4 w-4 text-danger" />
                  </ConfirmButton>
                </div>
              </div>
            </li>
          ),
        )}
      </ol>
      {editing === "new" ? (
        <QuestionForm testId={testId} onDone={() => setEditing(null)} />
      ) : (
        <Button variant="secondary" onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4" /> سؤال جديد
        </Button>
      )}
    </div>
  );
}
