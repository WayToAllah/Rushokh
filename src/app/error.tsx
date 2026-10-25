"use client";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/** An unexpected error inside a page: a clear message and a retry button, and the details stay in the server log */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center gap-4 px-5 text-center">
      <h1 className="text-2xl font-bold text-brand">حدث خطأ غير متوقع</h1>
      <p className="text-ink-soft">لم تكتمل العملية. أعد المحاولة، وإن تكرر الخطأ فأبلغ إدارة المنصة{error.digest ? ` وأرسل لهم الرمز ${error.digest}` : ""}.</p>
      <Button onClick={reset}>إعادة المحاولة</Button>
    </main>
  );
}
