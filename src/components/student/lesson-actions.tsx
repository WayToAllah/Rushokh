"use client";
import { Check } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { setLessonCompletedAction } from "@/server/actions/learning";

export function celebrate(stages: string[]) {
  for (const s of stages) toast.success(`مبارك! أتممت مرحلة ${s}، وشهادتك جاهزة.`, { duration: 8000 });
}

export function MarkListenedButton({ lessonId, listened, hasTests }: { lessonId: number; listened: boolean; hasTests: boolean }) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant={listened ? "secondary" : "primary"}
      aria-pressed={listened}
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await setLessonCompletedAction({ lessonId, completed: !listened });
          if (!r.ok) return void toast.error(r.error);
          if (!listened) {
            toast.success(hasTests ? "تم. بقي أن تجيب عن أسئلة الدرس ليُحتسب مكتملًا." : "تم تسجيل الدرس مسموعًا.");
            celebrate(r.data.completedStages);
          }
        })
      }
    >
      {pending ? <Spinner /> : listened ? <Check className="h-4 w-4" /> : null}
      {listened ? "مسموع — إلغاء" : "سمعت الدرس"}
    </Button>
  );
}
