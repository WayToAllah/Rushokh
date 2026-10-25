import { Brand } from "@/components/brand";

/** Account pages: the form on one side, and the academy's identity on the other on large screens */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
      <main className="flex flex-col px-5 py-8 sm:px-10">
        <Brand />
        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center py-10">{children}</div>
        <p className="text-center text-xs text-ink-faint">© رسوخ — أكاديمية العلم الشرعي</p>
      </main>
      <aside className="relative hidden overflow-hidden bg-brand lg:block" aria-hidden="true">
        <SanadArt />
      </aside>
    </div>
  );
}

/** The site's motif: a chain of stages (beads on a thread) climbing from the bottom up, and the last bead is gold */
const W = 220;
const H = 800;
const wave = (y: number) => W / 2 + Math.sin((y / H) * Math.PI * 2.2) * 46;
const threadPath = Array.from({ length: 41 }, (_, i) => {
  const y = H - (i * H) / 40;
  return `${i ? "L" : "M"}${wave(y).toFixed(1)} ${y.toFixed(1)}`;
}).join(" ");
const BEADS = [0.86, 0.66, 0.46, 0.26, 0.08].map((f) => ({ x: wave(H * f), y: H * f }));

function SanadArt() {
  return (
    <div className="absolute inset-0">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className="absolute inset-y-0 end-10 h-full w-[220px]">
        <path d={threadPath} fill="none" stroke="rgba(217,189,127,.4)" strokeWidth="1.5" />
        {BEADS.map((b, i) => {
          const last = i === BEADS.length - 1;
          return (
            <g key={i}>
              <circle cx={b.x} cy={b.y} r={last ? 17 : 11} fill={last ? "#a9813f" : "#0e332f"} stroke="#d9bd7f" strokeWidth="1.5" />
              {!last && <circle cx={b.x} cy={b.y} r="3.2" fill="#d9bd7f" />}
            </g>
          );
        })}
      </svg>
      <div className="absolute bottom-14 start-14 max-w-[19rem] text-white">
        <p className="font-display text-[2.1rem] leading-[1.55]">
          العلم بالتدرّج،
          <br />
          مرحلةً بعد مرحلة.
        </p>
        <p className="mt-4 text-sm leading-7 text-white/70">
          منهج واضح في فنون الشريعة: دروس مسجلة، وكتب مقررة، واختبارات تثبّت ما تعلمته، وشهادة عند إتمام كل مرحلة.
        </p>
      </div>
    </div>
  );
}
