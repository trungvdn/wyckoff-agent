// Hình minh họa tĩnh của trang giới thiệu: giống giao diện thật, ít chữ. Số liệu là ví dụ cố định (mã DEMO, dữ liệu
// tổng hợp), đi qua lib/format.ts như mọi con số khác; không gọi API và không phải khuyến nghị.
import { ChartCandlestick, FileSearch, Landmark, Radio, RefreshCcw, Scale, Sprout, Swords, type LucideIcon } from "lucide-react";
import { fmtInt, fmtMoney, fmtPnl, fmtPrice } from "@/lib/format";

/** Khung minh họa nằm trong thẻ bento: nền chìm, không bóng đổ riêng. */
const PANEL = "rounded-2xl border border-line bg-bg/70 p-4";

/** Biểu đồ vùng tích lũy minh họa: SC, AR, Spring, SOS trên mã DEMO. */
export function WyckoffChart({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 480 190" className={`h-auto w-full ${className}`} role="img" aria-label="Biểu đồ minh họa vùng tích lũy với SC, AR, Spring, SOS">
      <defs>
        <linearGradient id="landing-area" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" className="[stop-color:var(--color-pos)]" stopOpacity=".28" />
          <stop offset="1" className="[stop-color:var(--color-pos)]" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect x="60" y="66" width="280" height="76" rx="6" className="fill-path-2-soft" />
      <polygon fill="url(#landing-area)"
        points="8,28 30,50 50,78 70,154 95,74 120,106 150,126 180,96 210,114 240,136 262,162 290,124 320,94 345,70 372,48 400,56 430,32 470,16 470,190 8,190" />
      <polyline fill="none" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" className="stroke-pos"
        points="8,28 30,50 50,78 70,154 95,74 120,106 150,126 180,96 210,114 240,136 262,162 290,124 320,94 345,70 372,48 400,56 430,32 470,16" />
      <g className="font-mono text-xs font-semibold">
        <circle cx="70" cy="154" r="5" className="fill-neg" /><text x="58" y="176" className="fill-neg">SC</text>
        <circle cx="95" cy="74" r="5" className="fill-floor" /><text x="86" y="62" className="fill-floor">AR</text>
        <circle cx="262" cy="162" r="6" className="fill-path-2" /><text x="244" y="184" className="fill-path-2">Spring</text>
        <circle cx="372" cy="48" r="6" className="fill-pos" /><text x="360" y="36" className="fill-pos">SOS</text>
      </g>
    </svg>
  );
}

const LESSONS = [
  { title: "Cổ phiếu là gì", min: 4, state: "done" },
  { title: "Đọc bảng giá", min: 6, state: "now" },
  { title: "Các loại lệnh", min: 5, state: "todo" },
] as const;

/** Chặng 1: ba bài khóa Nhập môn và thanh tiến độ. */
export function FoundationVisual() {
  return (
    <div className={PANEL}>
      <div className="mb-3 flex items-center gap-3">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken"><div className="h-full w-2/5 rounded-full bg-path-1" /></div>
        <span className="font-mono text-xs font-semibold text-path-1 tabular-nums">{fmtInt(2)}/{fmtInt(5)}</span>
      </div>
      <ol className="grid gap-1.5">
        {LESSONS.map((l, i) => (
          <li key={l.title}
            className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm ${l.state === "now" ? "bg-path-1-soft outline-2 outline-path-1" : "bg-surface"}`}>
            <span className={`grid size-5 flex-none place-items-center rounded-full font-mono text-[11px] font-bold ${
              l.state === "done" ? "bg-path-1 text-on-path" : l.state === "now" ? "border-2 border-path-1 text-path-1" : "border-2 border-line-strong text-muted"}`}>
              {l.state === "done" ? "✓" : i + 1}
            </span>
            <span className={l.state === "now" ? "font-semibold text-fg" : "text-fg-2"}>{l.title}</span>
            <span className="ml-auto font-mono text-xs text-muted tabular-nums">{fmtInt(l.min)}′</span>
          </li>
        ))}
      </ol>
      <div className="mt-3 flex items-center justify-between rounded-xl border border-line px-3 py-2.5 text-sm">
        <span className="font-semibold text-fg">Quiz cuối bài</span>
        <span className="flex gap-1" aria-label="Đúng 4 trên 5 câu">
          {[1, 2, 3, 4, 5].map((n) => <span key={n} className={`size-2.5 rounded-full ${n <= 4 ? "bg-path-1" : "bg-line-strong"}`} />)}
        </span>
      </div>
    </div>
  );
}

/** Chặng 2: biểu đồ và thanh pha A–D. */
export function WyckoffVisual() {
  const phases = ["A", "B", "C", "D"];
  return (
    <div className={PANEL}>
      <div className="flex items-center justify-between text-xs">
        <span className="font-mono font-semibold text-fg">DEMO · 1D</span>
        <span className="rounded-full bg-pos-soft px-2 py-0.5 font-semibold text-path-4">Tích lũy · Pha D</span>
      </div>
      <WyckoffChart className="mt-1" />
      <div className="mt-2 grid grid-cols-4 gap-1.5">
        {phases.map((p, i) => (
          <span key={p} className={`rounded-md py-1 text-center font-mono text-xs font-semibold ${i === 3 ? "bg-path-2 text-on-path" : "bg-surface text-muted"}`}>
            Pha {p}
          </span>
        ))}
      </div>
    </div>
  );
}

const GAMES: { name: string; icon: LucideIcon }[] = [
  { name: "Dự đoán phiên", icon: Sprout },
  { name: "Bắt nhịp sóng", icon: ChartCandlestick },
  { name: "Soi báo cáo", icon: FileSearch },
  { name: "Nến mù 1v1", icon: Swords },
  { name: "Chu kỳ", icon: RefreshCcw },
  { name: "Định giá", icon: Scale },
  { name: "Lãi suất", icon: Landmark },
  { name: "Tín hiệu vĩ mô", icon: Radio },
];

/** Chặng 3: lưới biểu tượng các trò chơi ở Sảnh Gieo Hạt. */
export function GamesVisual() {
  return (
    <ul className="grid grid-cols-4 gap-2">
      {GAMES.map(({ name, icon: I }) => (
        <li key={name} className="flex flex-col items-center gap-1.5 rounded-2xl border border-line bg-bg/70 px-1 py-3 text-center">
          <span className="grid size-10 place-items-center rounded-xl bg-path-3-soft text-path-3"><I className="size-5" aria-hidden="true" /></span>
          <span className="text-xs leading-tight font-medium text-fg-2">{name}</span>
        </li>
      ))}
    </ul>
  );
}

/** Đường tài sản minh họa cho thẻ vốn ảo. */
function Spark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 48" className={`h-12 w-full ${className}`} aria-hidden="true" preserveAspectRatio="none">
      <polyline fill="none" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" className="stroke-pos"
        points="0,38 20,34 40,40 60,30 80,32 100,22 120,26 140,16 160,20 180,10 200,8" />
    </svg>
  );
}

/** Chặng 4: tổng tài sản vốn ảo, đường tài sản và nhãn quy tắc Chốt lỗ đã đạt. */
export function PracticeVisual() {
  return (
    <div className={PANEL}>
      <span className="text-xs text-muted">Tổng tài sản · vốn ảo</span>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="font-mono text-xl font-semibold text-fg tabular-nums">{fmtMoney(512_340_000)}</span>
        <span className="font-mono text-[13px] font-semibold text-pos tabular-nums">{fmtPnl(12_340_000, 2.47)}</span>
      </div>
      <Spark className="mt-1" />
      <div className="mt-2 flex items-center gap-2 rounded-xl border border-notice-warn bg-event-soft px-3 py-2 text-[13px] font-semibold text-fg">
        <span className="size-2 flex-none rounded-full bg-notice-warn" aria-hidden="true" />
        Chốt lỗ -7% đã đạt
      </div>
    </div>
  );
}

/** Ảnh ghép giao diện ở phần đầu trang: biểu đồ Wyckoff, thẻ tài sản vốn ảo, thẻ quiz, huy hiệu chứng nhận. */
export function HeroVisual() {
  return (
    <div className="relative mx-auto w-full max-w-[600px] pt-6 sm:pr-28 sm:pb-10" aria-label="Minh họa giao diện Paper2Pro" role="img">
      <div className="rounded-3xl border border-line bg-surface p-5 shadow-2xl shadow-black/25">
        <div>
          <b className="block font-mono text-sm text-fg">DEMO</b>
          <span className="text-xs text-muted">Khung ngày · dữ liệu tổng hợp</span>
        </div>
        <WyckoffChart className="mt-3" />
        <div className="mt-3 rounded-xl bg-sunken px-3.5 py-2.5 text-[13px] text-muted">
          Spring tại hỗ trợ <b className="font-mono text-fg tabular-nums">{fmtPrice(24.1)}</b> · Pha D
        </div>
      </div>

      <div className="absolute top-[48%] right-0 w-[210px] rounded-2xl border border-line bg-surface p-4 shadow-xl shadow-black/25 max-sm:hidden">
        <span className="text-xs text-muted">Tài khoản vốn ảo</span>
        <b className="block font-mono text-lg text-fg tabular-nums">{fmtMoney(512_340_000)}</b>
        <span className="font-mono text-xs font-semibold text-pos tabular-nums">{fmtPnl(12_340_000, 2.47)}</span>
        <Spark className="mt-1 h-8" />
      </div>

      <div className="mt-3 flex items-center gap-3 sm:absolute sm:bottom-0 sm:mt-0 rounded-2xl border border-line bg-surface py-3 pr-5 pl-3 shadow-xl shadow-black/25 sm:-left-2">
        <span className="grid size-10 place-items-center rounded-xl bg-event-soft text-event">
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="9" r="6" /><path d="m8.5 14-1.5 7 5-3 5 3-1.5-7" />
          </svg>
        </span>
        <div>
          <b className="block text-sm text-fg">Chứng nhận Cấp 2</b>
          <span className="text-xs text-muted">Thực Hành Sóng Wyckoff</span>
        </div>
      </div>

      <div className="absolute top-0 right-10 flex items-center gap-2 rounded-full border border-line bg-surface py-2 pr-4 pl-2 shadow-xl shadow-black/25 max-sm:hidden">
        <span className="grid size-7 place-items-center rounded-full bg-path-1 font-bold text-on-path text-sm">✓</span>
        <span className="text-[13px] font-semibold text-fg">Quiz đúng <span className="font-mono tabular-nums">{fmtInt(4)}/{fmtInt(5)}</span></span>
      </div>
    </div>
  );
}
