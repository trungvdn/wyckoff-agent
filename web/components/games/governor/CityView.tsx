// Thành phố của Thống Đốc Ngân Hàng (#103): cửa sổ sáng theo việc làm, trời nóng hoặc xám theo việc làm và giá cả, bóng bay
// đô la lên xuống theo giá đô la.
import { cx } from "@/components/ui/Card";
import type { Levels } from "@/lib/games/governorEvents";

const TOWERS = [[0, 58, 70], [62, 46, 104], [112, 62, 58], [178, 40, 122], [222, 54, 82], [500, 56, 96], [560, 44, 132], [608, 64, 66], [676, 46, 110], [726, 74, 78]];
/** `at` 0–99: cửa sổ sáng khi nhỏ hơn mức sáng của thành phố */
const WINDOWS = TOWERS.flatMap(([x, w, h]) => {
  const out: { x: number; y: number }[] = [];
  for (let y = 199 - h; y < 178; y += 17) for (let wx = x + 8; wx < x + w - 10; wx += 14) out.push({ x: wx, y });
  return out;
}).map((w, i) => ({ ...w, at: (i * 37) % 100 }));

export function CityView({ levels, className }: { levels: Levels; className?: string }) {
  const heat = (levels[0] + levels[1]) / 2;
  const lit = 48 + levels[0] * 13;
  const fade = (x: number) => Math.max(0, Math.min(1, (x - 0.5) / 2));
  return (
    <svg viewBox="0 0 800 190" preserveAspectRatio="xMidYMax slice" aria-hidden className={cx("block w-full", className)}>
      <defs>
        {["", "-hot", "-cold"].map((k) => (
          <linearGradient key={k} id={`gov-sky${k}`} x2="0" y2="1">
            <stop stopColor={`var(--color-gov-sky${k})`} />
            <stop offset="1" stopColor={`var(--color-gov-sky${k}-low)`} />
          </linearGradient>
        ))}
      </defs>
      <rect width="800" height="190" fill="url(#gov-sky)" />
      <rect width="800" height="190" fill="url(#gov-sky-hot)" className="transition-opacity duration-700" style={{ opacity: fade(heat) }} />
      <rect width="800" height="190" fill="url(#gov-sky-cold)" className="transition-opacity duration-700" style={{ opacity: fade(-heat) }} />
      <g className="transition-transform duration-700 ease-out" style={{ transform: `translateY(${26 - levels[2] * 9}px)` }}>
        <path d="M664 84l-8-14h16z" className="fill-gov-brass" />
        <circle cx="664" cy="48" r="25" className="fill-gov-balloon" />
        <text x="664" y="57" textAnchor="middle" className="fill-gov-collar text-[27px] font-bold">$</text>
      </g>
      <g className="fill-gov-tower">{TOWERS.map(([x, w, h]) => <rect key={x} x={x} y={190 - h} width={w} height={h} />)}</g>
      {WINDOWS.map((w) => <rect key={`${w.x}-${w.y}`} x={w.x} y={w.y} width="8" height="9" rx="1" className={cx("transition-[fill] duration-500", w.at < lit ? "fill-gov-lit" : "fill-gov-unlit")} />)}
      <rect x="318" y="113" width="146" height="63" className="fill-gov-stone-deep" />
      <path d="M300 104 390 66l90 38zM306 176h168v14H306zM312 104h156v9H312zM318 113h14v63h-14zM351 113h14v63h-14zM384 113h14v63h-14zM417 113h14v63h-14zM450 113h14v63h-14z" className="fill-gov-stone" />
      <circle cx="390" cy="90" r="9" className="fill-gov-brass" />
    </svg>
  );
}
