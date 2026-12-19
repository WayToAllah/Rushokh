// روابط مشاركة المحتوى بتفتح نفس العنصر في صفحة الطالب بعد تسجيل الدخول.
(function (global) {
  const labels = { lesson: "الدرس", book: "الكتاب", test: "الاختبار" };

  function parse(raw) {
    const match = /^(lesson|book|test)\/([1-9]\d*)$/.exec(raw || "");
    if (!match || !Number.isSafeInteger(Number(match[2]))) return null;
    return { kind: match[1], id: Number(match[2]) };
  }

  function label(kind) { return labels[kind] || ""; }

  function bind(onCopied) {
    document.addEventListener("click", async event => {
      const button = event.target.closest("button[data-share]");
      if (!button) return;
      const content = parse(button.dataset.share);
      if (!content) return;
      const url = new URL(`student.html#${content.kind}/${content.id}`, location.href).href;
      if (navigator.share) {
        try {
          await navigator.share({ title: button.dataset.shareTitle, url });
          return;
        } catch (err) {
          if (err.name === "AbortError") return;
        }
      }
      try {
        await navigator.clipboard.writeText(url);
        onCopied();
      } catch {
        window.prompt("انسخ رابط المشاركة", url);
      }
    });
  }

  global.RasokhShare = { parse, label, bind };
})(window);
