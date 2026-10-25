"use client";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FormAlert, Input, Textarea } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { gradeAttemptAction } from "@/server/actions/staff-work";

type Essay = { answerId: number; question: string; answer: string | null; maxPoints: number; modelAnswer: string | null };

export function GradeForm({
  attemptId,
  essays,
  autoEarned,
  autoTotal,
  passPercent,
}: {
  attemptId: number;
  essays: Essay[];
  autoEarned: number;
  autoTotal: number;
  passPercent: number;
}) {
  const [points, setPoints] = useState<Record<number, string>>({});
  const [feedback, setFeedback] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const essayTotal = essays.reduce((n, e) => n + e.maxPoints, 0);
  const essayEarned = essays.reduce((n, e) => n + (Number(points[e.answerId]) || 0), 0);
  const complete = essays.every((e) => points[e.answerId] !== undefined && points[e.answerId] !== "");
  const projected = Math.round(((autoEarned + essayEarned) / (autoTotal + essayTotal)) * 100);

  return (
    <div className="space-y-5">
      {essays.map((e, i) => (
        <div key={e.answerId} className="space-y-3">
          <p className="font-medium leading-7 text-ink">
            {i + 1}. {e.question}
          </p>
          <div className="whitespace-pre-wrap rounded-md border border-line bg-paper p-4 text-[0.9375rem] leading-8 text-ink">{e.answer}</div>
          {e.modelAnswer && (
            <details className="text-sm text-ink-soft">
              <summary className="cursor-pointer text-brand-600">الإجابة النموذجية</summary>
              <p className="mt-2 whitespace-pre-wrap rounded-md bg-brand-50 p-3 leading-7">{e.modelAnswer}</p>
            </details>
          )}
          <div className="grid gap-3 sm:grid-cols-[9rem_minmax(0,1fr)]">
            <label className="text-sm">
              <span className="mb-1 block font-medium text-ink">الدرجة من {e.maxPoints}</span>
              <Input
                type="number"
                inputMode="decimal"
                min={0}
                max={e.maxPoints}
                step={0.5}
                value={points[e.answerId] ?? ""}
                onChange={(ev) => setPoints((p) => ({ ...p, [e.answerId]: ev.target.value }))}
                aria-label={`درجة السؤال ${i + 1}`}
              />
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-medium text-ink">ملاحظة للطالب (اختياري)</span>
              <Textarea
                rows={2}
                className="min-h-11"
                value={feedback[e.answerId] ?? ""}
                onChange={(ev) => setFeedback((f) => ({ ...f, [e.answerId]: ev.target.value }))}
              />
            </label>
          </div>
        </div>
      ))}
      {error && <FormAlert>{error}</FormAlert>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="text-sm text-ink-soft">
          {complete ? (
            <>
              النتيجة النهائية: <strong className={projected >= passPercent ? "text-success" : "text-danger"}>{projected}%</strong> (النجاح من {passPercent}%)
            </>
          ) : (
            "ضع درجة لكل سؤال لاعتماد النتيجة."
          )}
        </p>
        <Button
          disabled={pending || !complete}
          onClick={() =>
            start(async () => {
              const r = await gradeAttemptAction({
                attemptId,
                grades: essays.map((e) => ({ answerId: e.answerId, points: Number(points[e.answerId]), feedback: feedback[e.answerId] || null })),
              });
              if (!r.ok) return setError(r.error);
              toast.success(r.message);
            })
          }
        >
          {pending && <Spinner />}
          اعتماد النتيجة
        </Button>
      </div>
    </div>
  );
}
