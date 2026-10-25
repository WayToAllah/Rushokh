"use client";
import { useEffect, useRef, useState } from "react";
import { Textarea } from "@/components/ui/field";
import { formatDateTime } from "@/lib/format";
import { saveNoteAction } from "@/server/actions/learning";

/** Private notes: saved automatically while typing (a second after stopping), and before leaving the page */
export function NotesEditor({ lessonId, initial, savedAt }: { lessonId: number; initial: string; savedAt: Date | null }) {
  const [text, setText] = useState(initial);
  const [status, setStatus] = useState<string>(savedAt ? `آخر حفظ: ${formatDateTime(savedAt)}` : "");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(text);
  const saved = useRef(initial);

  const save = async () => {
    timer.current = null;
    const body = latest.current;
    if (body === saved.current) return;
    setStatus("جارٍ الحفظ...");
    const r = await saveNoteAction({ lessonId, body });
    if (r.ok) {
      saved.current = body;
      setStatus("تم الحفظ");
    } else setStatus(`لم يتم الحفظ: ${r.error}`);
  };

  useEffect(() => {
    // Closing the page while typing: we try to save what's left
    const flush = () => {
      if (timer.current) {
        clearTimeout(timer.current);
        void save();
      }
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      if (timer.current) {
        clearTimeout(timer.current);
        void save();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div>
      <label htmlFor="note" className="mb-2 block text-sm text-ink-soft">
        ملاحظاتك على هذا الدرس. لا يراها أحد غيرك، وتُحفظ تلقائيًا.
      </label>
      <Textarea
        id="note"
        value={text}
        rows={10}
        maxLength={20000}
        placeholder="الفوائد، والمسائل التي تحتاج مراجعة، والأسئلة..."
        onChange={(e) => {
          setText(e.target.value);
          latest.current = e.target.value;
          setStatus("");
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(save, 1000);
        }}
        onBlur={() => {
          if (timer.current) {
            clearTimeout(timer.current);
            void save();
          }
        }}
      />
      <p className="mt-2 h-5 text-xs text-ink-faint" aria-live="polite">
        {status}
      </p>
    </div>
  );
}
