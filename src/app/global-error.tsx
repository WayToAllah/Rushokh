"use client";

/** A last resort if the layout itself fails: a minimal page with no dependencies */
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="ar" dir="rtl">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#f6f2e7", color: "#16241f", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0 }}>
        <div style={{ textAlign: "center", padding: 24 }}>
          <h1>حدث خطأ غير متوقع</h1>
          <p>أعد تحميل الصفحة بعد قليل.</p>
          <button onClick={reset} style={{ padding: "10px 20px", borderRadius: 8, border: 0, background: "#0e332f", color: "#fff", cursor: "pointer" }}>
            إعادة المحاولة
          </button>
        </div>
      </body>
    </html>
  );
}
