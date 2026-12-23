"use client";

// Bảng đối chất (#103): hai dòng đã ghim vẽ chung một trục, tính bằng thay đổi so với quý đầu nên cùng xuất phát từ một
// điểm; phần hở giữa hai đường được tô để thấy chúng tách nhau hay đi cùng nhau.
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { QUARTERS, ROWS, lower, signedTy } from "@/lib/games/redflag";
import { change, type RedFlagCase, type RowKey } from "@/lib/games/redflagCases";

const TONE = [{ line: "stroke-redflag-a", fill: "fill-redflag-a" }, { line: "stroke-redflag-b", fill: "fill-redflag-b" }];

export function ContrastBoard({ c, pins, compact }: {
  c: RedFlagCase;
  pins: RowKey[];
  /** Khung hẹp, đã có lời giải: thu thấp để nhường chỗ */
  compact: boolean;
}) {
  return (
    <section aria-label="Bảng đối chất" className="game-card flex min-w-0 flex-1 flex-col rounded-xl px-3.5 py-2.5 @4xl:px-4 @4xl:py-3.5">
      <h2 className="m-0 text-base leading-snug font-bold text-fg @4xl:text-lg">
        {pins.length === 2 ? "Hai dòng này có khớp nhau không?" : pins.length ? "Ghim thêm một dòng để đối chất" : "Ghim hai dòng để đối chất"}
      </h2>
      <p className="m-0 text-sm text-muted">Thay đổi so với {QUARTERS[0]}</p>
      <Plot c={c} pins={pins} compact={compact} />
    </section>
  );
}

function Plot({ c, pins, compact }: { c: RedFlagCase; pins: RowKey[]; compact: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [{ w, h }, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const lines = pins.map((k) => c.data[k].map((v) => v - c.data[k][0]));
  const all = [0, ...lines.flat()];
  const pad = Math.max(1, Math.max(...all) - Math.min(...all)) * 0.08;
  const lo = Math.min(...all) - pad;
  const hi = Math.max(...all) + pad;
  const labelW = Math.min(178, w * 0.44);
  const x = (i: number) => 10 + (i * Math.max(0, w - labelW - 14)) / 3;
  const y = (v: number) => 14 + ((hi - v) / (hi - lo)) * Math.max(0, h - 44);
  const path = (l: number[]) => l.map((v, i) => `${x(i)},${y(v)}`);
  // Nhãn hai đường cách nhau ít nhất 40px
  let ys = lines.map((l) => y(l[3]));
  if (ys.length === 2 && Math.abs(ys[0] - ys[1]) < 40) {
    const mid = Math.max(36, Math.min(h - 66, (ys[0] + ys[1]) / 2));
    ys = ys[0] <= ys[1] ? [mid - 20, mid + 20] : [mid + 20, mid - 20];
  }
  const label = pins.length ? pins.map((k) => `${lower(ROWS[k].label)} ${signedTy(change(c.data[k]))}`).join("; ") : "Chưa ghim dòng nào";
  return (
    <div ref={ref} className={cx(compact ? "h-[112px]" : "h-[150px]", "relative @4xl:h-auto @4xl:min-h-[216px] @4xl:flex-1")}>
      {w > 0 && (
        <svg role="img" aria-label={label} className="absolute inset-0 size-full overflow-visible">
          <path d={`M0 ${y(0)}H${x(3)}`} className="stroke-line-strong" strokeDasharray="4 5" />
          {QUARTERS.map((q, i) => (w >= 460 || i % 3 === 0) && (
            <text key={q} x={x(i)} y={h - 6} textAnchor={i === 0 ? "start" : i === 3 ? "end" : "middle"} className="fill-muted text-[13px] tabular-nums">{q}</text>
          ))}
          {lines.length === 2 && <path key={pins.join()} d={`M${path(lines[0]).join("L")}L${path(lines[1]).reverse().join("L")}z`} className="fill-redflag-thread/15" />}
          {lines.map((l, j) => {
            const ly = Math.max(16, Math.min(h - 46, ys[j]));
            return (
              <g key={pins[j]}>
                <path d={`M${path(l).join("L")}`} fill="none" className={TONE[j].line} strokeWidth={3.5} strokeLinejoin="round" strokeLinecap="round" />
                <circle cx={x(3)} cy={y(l[3])} r={5} className={TONE[j].fill} />
                <text x={x(3) + 13} y={ly} className={cx(TONE[j].fill, "text-sm font-semibold")}>{ROWS[pins[j]].label}</text>
                <text x={x(3) + 13} y={ly + 18} className={cx(TONE[j].fill, "text-sm font-semibold tabular-nums")}>{signedTy(l[3])}</text>
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}
