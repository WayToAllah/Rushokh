import { CircleCheck, Clock, FileQuestion } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";

type T = { id: number; title: string; passPercent: number; questionCount: number; passed: boolean; pending: boolean; lastScore: number | null };

export function TestRow({ test }: { test: T }) {
  return (
    <li>
      <Link href={`/learn/tests/${test.id}`} className="flex items-center gap-3 px-5 py-4 hover:bg-brand-50/60">
        {test.passed ? (
          <CircleCheck className="h-5 w-5 shrink-0 text-success" />
        ) : test.pending ? (
          <Clock className="h-5 w-5 shrink-0 text-warning" />
        ) : (
          <FileQuestion className="h-5 w-5 shrink-0 text-brand-500" />
        )}
        <div className="min-w-0 flex-1">
          <p className="font-medium text-ink">{test.title}</p>
          <p className="text-xs text-ink-faint">
            {test.questionCount} {test.questionCount <= 10 && test.questionCount > 2 ? "أسئلة" : "سؤالًا"} — النجاح من {test.passPercent}%
          </p>
        </div>
        {test.passed ? (
          <Badge tone="success">ناجح{test.lastScore != null ? ` — ${test.lastScore}%` : ""}</Badge>
        ) : test.pending ? (
          <Badge tone="warning">قيد التصحيح</Badge>
        ) : test.lastScore != null ? (
          <Badge tone="danger">آخر محاولة {test.lastScore}%</Badge>
        ) : (
          <Badge>لم يُؤدَّ بعد</Badge>
        )}
      </Link>
    </li>
  );
}
