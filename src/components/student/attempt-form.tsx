"use client";
import { Timer } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/field";
import { ProgressBar } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/cn";
import { saveDraftAction, submitAttemptAction } from "@/server/actions/learning";

type Q = { id: number; type: "mcq" | "true_false" | "fill" | "essay"; prompt: string; points: number; options: { id: number; text: string }[] };
type Answers = Record<string, { optionId?: number | null; text?: string | null }>;

const TYPE_LABEL: Record<Q["type"], string> = { mcq: "اختيار من متعدد", true_false: "صح أو خطأ", fill: "أكمل", essay: "سؤال مقالي" };

export function AttemptForm({ attemptId, questions, initial, deadline }: { attemptId: number; questions: Q[]; initial: Answers; deadline: string | null }) {
  const [answers, setAnswers] = useState<Answers>(initial);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, startSubmit] = useTransition();
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The latest answers for the save timer (updated with the state, not during render)
  const latest = useRef(answers);

  const answered = useMemo(
    () =>
      questions.filter((q) => {
        const a = answers[String(q.id)];
        return q.type === "mcq" || q.type === "true_false" ? a?.optionId != null : !!a?.text?.trim();
      }).length,
    [answers, questions],
  );
  const unanswered = questions.length - answered;

  const save = useCallback(async function run(): Promise<void> {
    timer.current = null;
    if (!dirty.current) return;
    dirty.current = false;
    setSaveState("saving");
    const r = await saveDraftAction({ attemptId, answers: latest.current });
    setSaveState(r.ok ? "saved" : "error");
    if (!r.ok) {
      // We retry automatically (network interruption for example)
      dirty.current = true;
      timer.current = setTimeout(() => void run(), 5000);
    }
  }, [attemptId]);

  const update = (qid: number, patch: { optionId?: number; text?: string }) => {
    const key = String(qid);
    const next = { ...latest.current, [key]: { ...latest.current[key], ...patch } };
    latest.current = next;
    setAnswers(next);
    dirty.current = true;
    setSaveState("idle");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(save, 1200);
  };

  // A warning before leaving the page while there are unsaved answers
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current && !submitting) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [submitting]);

  const submit = () =>
    startSubmit(async () => {
      if (timer.current) clearTimeout(timer.current);
      dirty.current = false;
      const r = await submitAttemptAction({ attemptId, answers: latest.current });
      // On success the server action redirects to the result page; we only get here on error
      if (r && !r.ok) {
        toast.error(r.error);
        setConfirmOpen(false);
      }
    });

  return (
    <div>
      <div className="sticky top-16 z-30 -mx-4 mb-6 border-b border-line bg-paper/95 px-4 py-3 backdrop-blur sm:top-16">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <div className="flex min-w-48 flex-1 items-center gap-3">
            <ProgressBar value={(answered / questions.length) * 100} label="الأسئلة المجاب عنها" />
            <span className="shrink-0 text-sm text-ink-soft">
              {answered} من {questions.length}
            </span>
          </div>
          {deadline && <Countdown deadline={deadline} onExpire={submit} />}
          <span className="text-xs text-ink-faint" aria-live="polite">
            {saveState === "saving" ? "جارٍ الحفظ..." : saveState === "saved" ? "تم حفظ إجاباتك" : saveState === "error" ? "تعذّر الحفظ، سنعيد المحاولة" : ""}
          </span>
        </div>
      </div>

      <ol className="space-y-6">
        {questions.map((q, i) => {
          const a = answers[String(q.id)] ?? {};
          return (
            <li key={q.id} className="rounded-[var(--radius-lg)] border border-line bg-surface p-5 sm:p-6">
              <fieldset>
                <legend className="w-full">
                  <span className="mb-2 flex items-center justify-between gap-3 text-xs text-ink-faint">
                    <span>
                      السؤال {i + 1} — {TYPE_LABEL[q.type]}
                    </span>
                    {q.points > 1 && <span>{q.points} درجات</span>}
                  </span>
                  <span className="block whitespace-pre-wrap text-[1.0625rem] font-medium leading-8 text-ink">{q.prompt}</span>
                </legend>
                <div className="mt-4">
                  {(q.type === "mcq" || q.type === "true_false") && (
                    <div className={cn("grid gap-2", q.type === "true_false" && "grid-cols-2")}>
                      {q.options.map((o) => {
                        const checked = a.optionId === o.id;
                        return (
                          <label
                            key={o.id}
                            className={cn(
                              "flex cursor-pointer items-center gap-3 rounded-[var(--radius-md)] border px-4 py-3 text-[0.9375rem] transition-colors",
                              checked ? "border-brand-500 bg-brand-50 text-brand" : "border-line hover:border-line-strong hover:bg-paper",
                            )}
                          >
                            <input
                              type="radio"
                              name={`q${q.id}`}
                              value={o.id}
                              checked={checked}
                              onChange={() => update(q.id, { optionId: o.id })}
                              className="h-4 w-4 accent-[var(--color-brand-500)]"
                            />
                            {o.text}
                          </label>
                        );
                      })}
                    </div>
                  )}
                  {q.type === "fill" && (
                    <Input
                      value={a.text ?? ""}
                      maxLength={500}
                      onChange={(e) => update(q.id, { text: e.target.value })}
                      placeholder="اكتب الإجابة"
                      aria-label={`إجابة السؤال ${i + 1}`}
                      autoComplete="off"
                    />
                  )}
                  {q.type === "essay" && (
                    <>
                      <Textarea
                        value={a.text ?? ""}
                        maxLength={5000}
                        rows={6}
                        onChange={(e) => update(q.id, { text: e.target.value })}
                        placeholder="اكتب إجابتك"
                        aria-label={`إجابة السؤال ${i + 1}`}
                      />
                      <p className="mt-1 text-xs text-ink-faint">يصحح هذا السؤال أحد المصححين، وتظهر النتيجة النهائية بعد التصحيح.</p>
                    </>
                  )}
                </div>
              </fieldset>
            </li>
          );
        })}
      </ol>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] bg-brand-50 p-5">
        <p className="text-sm text-brand-600">{unanswered ? `بقي ${unanswered} من الأسئلة دون إجابة.` : "أجبت عن جميع الأسئلة."}</p>
        <Button size="lg" onClick={() => setConfirmOpen(true)} disabled={submitting}>
          تسليم الإجابات
        </Button>
      </div>

      <Dialog open={confirmOpen} onOpenChange={(o) => !submitting && setConfirmOpen(o)} title="تسليم الإجابات" size="sm">
        <p className="text-sm leading-7 text-ink-soft">
          {unanswered ? `لم تُجب عن ${unanswered} من الأسئلة، وستُحتسب خطأ. ` : ""}
          بعد التسليم لا يمكن تعديل الإجابات.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirmOpen(false)} disabled={submitting}>
            مراجعة الإجابات
          </Button>
          <Button onClick={submit} disabled={submitting}>
            {submitting && <Spinner />}
            تسليم الآن
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

function Countdown({ deadline, onExpire }: { deadline: string; onExpire: () => void }) {
  const end = useMemo(() => new Date(deadline).getTime(), [deadline]);
  const [left, setLeft] = useState(() => Math.max(0, end - Date.now()));
  const fired = useRef(false);
  useEffect(() => {
    const t = setInterval(() => {
      const l = Math.max(0, end - Date.now());
      setLeft(l);
      if (l === 0 && !fired.current) {
        fired.current = true;
        toast.info("انتهى الوقت، يتم تسليم إجاباتك.");
        onExpire();
      }
    }, 1000);
    return () => clearInterval(t);
  }, [end, onExpire]);
  const m = Math.floor(left / 60000);
  const s = Math.floor((left % 60000) / 1000);
  return (
    <span
      className={cn(
        "flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold tabular-nums",
        left < 120_000 ? "bg-danger-100 text-danger" : "bg-sunken text-ink",
      )}
      role="timer"
      aria-label="الوقت المتبقي"
    >
      <Timer className="h-4 w-4" />
      <span dir="ltr">
        {m}:{String(s).padStart(2, "0")}
      </span>
    </span>
  );
}
