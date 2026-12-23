// Hình vẽ của Thám Tử Báo Cáo Tài Chính (#103): biểu tượng năm kết luận, tranh tập hồ sơ ở sảnh, đường nhỏ trên bảng.
import type { ReactNode } from "react";
import type { CaseKind, Quad } from "@/lib/games/redflagCases";

const PATHS: Record<CaseKind, ReactNode> = {
  "fake-profit": <><path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z" /><path d="M9 8h6M9 12h3" /></>,
  inventory: <path d="M3 13h8v8H3zM13 13h8v8h-8zM8 4h8v8H8z" />,
  "short-funding": <><path d="M3 21V11l6 4v-4l6 4V5h6v16z" /><path d="M3 6h6M6 3v6" /></>,
  "one-off": <><path d="M3 11l9-8 9 8M6 9v12h12V9" /><path d="M9 15h6M12 12l3 3-3 3" /></>,
  clean: <><path d="M12 3l8 3v6c0 5-3.5 7.500-8 9-4.500-1.500-8-4-8-9V6z" /><path d="M8.500 12l2.500 2.500 4.500-5" /></>,
};

export function KindIcon({ kind, className }: { kind: CaseKind; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      {PATHS[kind]}
    </svg>
  );
}

/** Đường 4 quý trên một dòng. `floor`: biên độ tối thiểu, để số nhỏ dao động không vẽ thành sóng lớn. */
export function Spark({ values, floor }: { values: Quad; floor: number }) {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = Math.max(hi - lo, Math.abs(hi) * 0.25, floor, 1);
  const y = (v: number) => 20 - ((v - lo) / span) * 16;
  return (
    <svg width={56} height={24} viewBox="0 0 56 24" aria-hidden className="ml-auto block">
      <polyline points={values.map((v, i) => `${3 + i * 16.5},${y(v)}`).join(" ")} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" opacity={0.75} />
      <circle cx={52.5} cy={y(values[3])} r={2.6} fill="currentColor" />
    </svg>
  );
}

function Line({ y, w, tone }: { y: number; w: number; tone?: string }) {
  return (
    <>
      <rect x={92} y={y} width={w} height={11} rx={3} className={tone ?? "fill-muted/40"} />
      <path d={`M300 ${y + 9}l22-3 22-3 22-3`} className="stroke-muted/60" strokeWidth={3} fill="none" />
    </>
  );
}

/** Tập hồ sơ mở, hai dòng được ghim và nối chỉ đỏ, biểu đồ đang tách ra, con dấu Phá án. */
export function DossierArt({ className }: { className?: string }) {
  const pins = [[78, 252], [82, 368], [382, 238], [508, 146]];
  return (
    <svg viewBox="0 0 640 500" role="img" aria-label="Tập hồ sơ mở, hai dòng số liệu được ghim và nối bằng chỉ đỏ, biểu đồ bên cạnh cho thấy hai đường tách xa nhau" className={className}>
      <path d="M34 70q0-14 14-14h128l22 26h210q14 0 14 14v356q0 14-14 14H48q-14 0-14-14z" className="fill-game-redflag/85" />
      <path d="M34 96h388v356q0 14-14 14H48q-14 0-14-14z" className="fill-game-shadow opacity-30" />
      <g transform="rotate(-2 220 280)">
        <rect x={56} y={92} width={350} height={356} rx={4} className="fill-game-paper stroke-game-redflag/30" />
        <rect x={92} y={118} width={150} height={17} rx={4} className="fill-fg/80" />
        <Line y={168} w={120} /><Line y={204} w={90} />
        <rect x={76} y={232} width={310} height={32} rx={4} className="fill-redflag-a/20" /><Line y={242} w={140} tone="fill-redflag-a" />
        <Line y={284} w={104} /><Line y={320} w={126} />
        <rect x={76} y={348} width={310} height={32} rx={4} className="fill-redflag-b/20" /><Line y={358} w={96} tone="fill-redflag-b" />
        <Line y={400} w={132} />
      </g>
      <g transform="rotate(3 510 240)">
        <rect x={394} y={147} width={232} height={206} rx={6} className="fill-game-shadow opacity-40" />
        <rect x={388} y={138} width={232} height={206} rx={6} className="fill-surface stroke-line-strong" />
        <path d="M412 262L470 246 528 212 592 168V312L528 286 470 270z" className="fill-redflag-thread/20" />
        <path d="M412 262L470 246 528 212 592 168" className="stroke-redflag-a" strokeWidth={6} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        <path d="M412 262L470 270 528 286 592 312" className="stroke-redflag-b" strokeWidth={6} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      </g>
      <path d="M78 252C10 290 30 350 82 368M382 238Q440 90 508 146" className="stroke-redflag-thread" strokeWidth={4} fill="none" />
      {pins.map(([x, y]) => (
        <g key={x}><circle cx={x} cy={y} r={10} className="fill-redflag-thread" /><circle cx={x - 3} cy={y - 3} r={3} className="fill-surface/60" /></g>
      ))}
      <g transform="rotate(-9 504 415)">
        <rect x={418} y={384} width={172} height={62} rx={7} fill="none" className="stroke-game-solved" strokeWidth={6} />
        <text x={504} y={427} textAnchor="middle" fontSize={32} className="fill-game-solved font-bold">PHÁ ÁN</text>
      </g>
    </svg>
  );
}
