"use client";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { setBookPageAction } from "@/server/actions/learning";
import { celebrate } from "./lesson-actions";

export function BookPageForm({ bookId, current, total }: { bookId: number; current: number; total: number }) {
  const [value, setValue] = useState(String(current));
  const [pending, start] = useTransition();
  const changed = Number(value) !== current;
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await setBookPageAction({ bookId, page: Number(value) });
          if (!r.ok) return void toast.error(r.error);
          setValue(String(r.data.page));
          toast.success(r.data.page >= total ? "أتممت الكتاب، بارك الله فيك." : `تم الحفظ: وصلت للصفحة ${r.data.page}.`);
          celebrate(r.data.completedStages);
        });
      }}
    >
      <label className="text-sm text-ink-soft" htmlFor={`page-${bookId}`}>
        وصلت للصفحة
      </label>
      <Input
        id={`page-${bookId}`}
        type="number"
        inputMode="numeric"
        min={0}
        max={total}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="h-9 w-20 text-center"
      />
      <span className="text-sm text-ink-faint">من {total}</span>
      <Button type="submit" size="sm" variant={changed ? "primary" : "secondary"} disabled={pending || !changed}>
        {pending && <Spinner />}
        حفظ
      </Button>
    </form>
  );
}
