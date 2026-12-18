"use client";

// Cách xem Mùa vụ của tab Chỉ số (V4 18/12/2026): mỗi đường một năm theo tháng 1–12 (năm nay, năm trước, bình quân 3 năm
// và 5 năm trước đó), số do server tính (wyckoff/macro_view.py `season`, chỉ tháng đủ số của mọi năm trong nhóm). Tháng
// chưa có số thì đường ngắt, không nội suy.
import { useState } from "react";
import { cx } from "@/components/ui/Card";
import { macroAxis, macroValue } from "@/lib/macro";

type Line = { key: string; label: string; values: (number | null)[] };

const STYLE: Record<string, { stroke: string; dash?: string; dot: string }> = {
  cur: { stroke: "var(--color-macro)", dot: "bg-macro" },
  prev: { stroke: "var(--color-macro-cmp)", dot: "bg-macro-cmp" },
  avg3: { stroke: "var(--color-fg-2)", dash: "5 4", dot: "bg-fg-2" },
  avg5: { stroke: "var(--color-muted)", dash: "2 3", dot: "bg-muted" },
};

export function SeasonChart({ lines, unit, name, className }: { lines: Line[]; unit: string; name: string; className?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const vals = lines.flatMap((l) => l.values.filter((v): v is number => v != null));
  if (!vals.length) {
    return <p className={cx("m-0 flex items-center justify-center rounded-md border border-dashed border-line text-sm text-muted", className)}>Chưa đủ số để so sánh theo mùa vụ.</p>;
  }
  const W = 720, H = 300, L = 56, R = 12, T = 12, B = 28;
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (lo === hi) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.08;
  lo -= pad; hi += pad;
  const x = (m: number) => L + (m / 11) * (W - L - R);
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const ticks = Array.from({ length: 5 }, (_, i) => lo + ((hi - lo) * i) / 4);
  const path = (vs: (number | null)[]) => vs.reduce((d, v, m) => {
    if (v == null) return d;
    const prev = m > 0 && vs[m - 1] != null;
    return `${d}${prev ? "L" : "M"}${x(m).toFixed(1)},${y(v).toFixed(1)}`;
  }, "");
  return (
    <div className={cx("flex min-h-0 flex-col gap-2", className)}>
      <ul aria-label="Chú giải" className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-xs text-fg-2">
        {lines.map((l) => (
          <li key={l.key} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={cx("h-0.5 w-3", STYLE[l.key]?.dot)} />{l.label}
          </li>
        ))}
      </ul>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" className="block h-auto max-h-[420px] w-full"
          aria-label={`${name} theo mùa vụ: ${lines.map((l) => l.label).join(", ")}`}
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const px = ((e.clientX - r.left) / r.width) * W;
            setHover(Math.max(0, Math.min(11, Math.round(((px - L) / (W - L - R)) * 11))));
          }}
          onPointerLeave={() => setHover(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--color-grid)" vectorEffect="non-scaling-stroke" />
              <text x={L - 6} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize="11" fill="var(--color-muted)" className="font-mono">{macroAxis(t, unit)}</text>
            </g>
          ))}
          {Array.from({ length: 12 }, (_, m) => (
            <text key={m} x={x(m)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--color-muted)">T{m + 1}</text>
          ))}
          {hover != null && <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} stroke="var(--color-fg-2)" strokeOpacity="0.4" vectorEffect="non-scaling-stroke" />}
          {[...lines].reverse().map((l) => (
            <path key={l.key} d={path(l.values)} fill="none" stroke={STYLE[l.key]?.stroke} strokeWidth={l.key === "cur" ? 2.5 : 1.75}
              strokeDasharray={STYLE[l.key]?.dash} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          ))}
        </svg>
        {hover != null && (
          <div aria-hidden="true" className={cx("pointer-events-none absolute top-2 z-10 flex min-w-44 flex-col gap-0.5 rounded-md border border-line-strong bg-raised px-2.5 py-1.5 text-xs shadow-md tabular-nums",
            hover > 5 ? "left-16" : "right-3")}>
            <span className="text-[11px] text-muted">Tháng {hover + 1}</span>
            {lines.map((l) => (
              <span key={l.key} className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-1.5 text-fg-2"><span className={cx("h-0.5 w-2.5", STYLE[l.key]?.dot)} />{l.label}</span>
                <span className="font-mono font-semibold text-fg">{macroValue(l.values[hover], unit)}</span>
              </span>
            ))}
          </div>
        )}
      </div>
      <p className="m-0 text-[11px] text-muted">Bình quân nhiều năm chỉ tính tháng đủ số của mọi năm trong nhóm; tháng chưa có số thì đường ngắt.</p>
    </div>
  );
}
