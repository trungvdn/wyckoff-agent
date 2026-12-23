// Hình vẽ của Bắt Nhịp Sóng Wyckoff (#103): người lướt sóng, bốn dáng sóng, nến chờ, tranh ở sảnh. SVG, màu lấy từ token.
import { cx } from "@/components/ui/Card";
import { isUp, type WaveFamily } from "@/lib/games/replay";

/** Người lướt sóng, gốc (0,0) là mặt ván; màu theo `currentColor`. */
export function Surfer({ scale = 1 }: { scale?: number }) {
  return (
    <g transform={`scale(${scale})`}>
      <path d="M-21 0Q0 7 23-3Q3 0-21 0Z" fill="currentColor" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
      <path d="M-9-3L-6-11L1-17L8-10L10-3M1-17L3-29M3-27L-9-22M3-27L15-31" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="5" cy="-37" r="6.5" className="fill-ride-skin" />
      <path d="M-2-39Q5-49 12-39Z" fill="currentColor" />
    </g>
  );
}

const SHAPES: Record<WaveFamily, { d: string; end: [number, number] }> = {
  sos: { d: "M4 46Q16 34 26 44T46 30Q60 18 84 7", end: [84, 7] },
  utad: { d: "M4 46Q16 34 26 44T46 24Q56 4 64 26T86 48", end: [86, 48] },
  sow: { d: "M4 18Q16 30 26 20T46 34Q60 46 84 57", end: [84, 57] },
  spring: { d: "M4 18Q16 30 26 20T46 40Q56 60 64 38T86 16", end: [86, 16] },
};

/** Dáng sóng: vùng nước, mép bờ và đường giá đi tiếp hay quay lại. */
export function WaveShape({ family, className }: { family: WaveFamily; className?: string }) {
  const up = isUp(family), s = SHAPES[family], y = up ? 26 : 38;
  return (
    <svg viewBox="0 0 96 64" aria-hidden className={cx("shrink-0", family === "sos" || family === "sow" ? "text-ride-go" : "text-ride-back", className)}>
      <rect y={up ? y : 0} width="96" height={up ? 64 - y : y} rx="6" className="fill-sea-water/30" />
      <path d={`M0 ${y}H96`} className="stroke-sea-water" strokeWidth="3" strokeDasharray="7 5" />
      <path d={s.d} fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
      <circle cx={s.end[0]} cy={s.end[1]} r="6" fill="currentColor" />
    </svg>
  );
}

export function WaitPicture({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 96 64" aria-hidden className={cx("shrink-0", className)}>
      <path d="M2 54Q12 46 22 54T42 54T62 54T82 54T102 54" fill="none" className="stroke-sea-water" strokeWidth="4" />
      <g transform="translate(34 48)" className="text-ride-me"><Surfer /></g>
      <path d="M74.5 6V14M74.5 36V44" className="stroke-muted" strokeWidth="3" />
      <rect x="68" y="14" width="13" height="22" rx="3" fill="none" className="stroke-muted" strokeWidth="3" strokeDasharray="5 4" />
    </svg>
  );
}

const CANDLES: [number, number, number, boolean][] = [[60, 190, 40, true], [104, 176, 30, false], [148, 186, 34, true], [192, 202, 30, false], [236, 176, 46, true], [280, 136, 50, true]];

export function LobbyArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 640 440" preserveAspectRatio="xMidYMid slice" aria-hidden className={cx("block", className)}>
      <defs>
        <linearGradient id="ride-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-sea-sky)" /><stop offset="1" stopColor="var(--color-sea-sky-low)" />
        </linearGradient>
        <linearGradient id="ride-water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-sea-water)" /><stop offset="1" stopColor="var(--color-sea-water-deep)" />
        </linearGradient>
      </defs>
      <rect width="640" height="440" fill="url(#ride-sky)" />
      <circle cx="530" cy="82" r="36" className="fill-sea-sun" />
      <path d="M0 300Q90 250 170 285Q250 320 320 230Q380 150 470 160Q560 172 552 240Q520 205 475 222Q430 242 470 300Q540 340 640 318V440H0Z" fill="url(#ride-water)" />
      <path d="M0 300Q90 250 170 285Q250 320 320 230Q380 150 470 160Q560 172 552 240" fill="none" className="stroke-sea-foam" strokeWidth="9" strokeLinecap="round" />
      <path d="M0 384Q80 352 160 382T320 384T480 382T640 378V440H0Z" className="fill-sea-water-deep" />
      {CANDLES.map(([x, y, h, up]) => (
        <g key={x} transform={`translate(${x} ${y})`} className={up ? "fill-pos" : "fill-neg"}>
          <rect x="-2" y="-12" width="4" height={h + 24} /><rect x="-9" width="18" height={h} rx="3" />
        </g>
      ))}
      <g transform="translate(372 176) rotate(-28)" className="text-ride-me"><g className="animate-ride-bob"><Surfer scale={2.3} /></g></g>
    </svg>
  );
}
