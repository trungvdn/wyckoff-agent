"use client";

// Đường diễn biến trên thẻ KPI trang Thế giới: điểm thật của chỉ số (chuỗi ngày 3 tháng theo phiên, chuỗi tháng 24 kỳ),
// thang theo khoảng thấp nhất – cao nhất của chính đoạn này, mốc đầu cuối ghi dưới, rê chuột hoặc chạm hiện ngày và giá
// trị. Không làm mượt, không nội suy, không chuyển động liên tục.
import { useId, useState } from "react";
import { cx } from "@/components/ui/Card";
import { worldPeriod, worldValue } from "@/lib/macroWorld";
import type { MacroFreq } from "@/lib/types";

export function WorldSpark({ points, label, freq, unit, ckey, className, axis = true }: {
  points: { p: string; v: number }[]; label: string; freq: MacroFreq; unit: string; ckey: string; className?: string;
  /** mốc đầu, cuối dưới đường; thẻ KPI tắt vì đã ghi ngày quan sát */
  axis?: boolean;
}) {
  const gid = useId().replace(/:/g, "");
  const [hover, setHover] = useState<number | null>(null);
  if (points.length < 2) {
    return <div aria-hidden="true" className={cx("grid place-items-center rounded-md border border-dashed border-line text-[11px] text-faint", className)}>Chưa đủ kỳ để vẽ</div>;
  }
  const W = 200, H = 40, PAD = 4;
  const vals = points.map((x) => x.v);
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const span = hi - lo || 1;
  const xy = (i: number, v: number) => [(i / (points.length - 1)) * W, PAD + (1 - (v - lo) / span) * (H - 2 * PAD)] as const;
  const pts = points.map((x, i) => xy(i, x.v));
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
  const first = pts[0];
  const at = hover ?? points.length - 1;
  const [hx, hy] = pts[at];
  const zero = lo < 0 && hi > 0 ? xy(0, 0)[1] : null;
  return (
    <div className={cx("flex flex-col gap-0.5", className)}>
      <div className="relative min-h-0 flex-1"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setHover(Math.max(0, Math.min(points.length - 1, Math.round(((e.clientX - r.left) / r.width) * (points.length - 1)))));
        }}
        onPointerLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${label}: từ ${worldValue(points[0].v, unit, ckey)} ngày ${worldPeriod(points[0].p, freq)} tới ${worldValue(points[points.length - 1].v, unit, ckey)} ngày ${worldPeriod(points[points.length - 1].p, freq)}`}
          className="block size-full overflow-visible">
          <defs>
            <linearGradient id={`ws-${gid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-macro)" stopOpacity="0.12" />
              <stop offset="100%" stopColor="var(--color-macro)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {/* đường tham chiếu: mức đầu đoạn (hoặc 0 với chuỗi đổi dấu) */}
          <line x1="0" x2={W} y1={zero ?? first[1]} y2={zero ?? first[1]} stroke="var(--color-line-strong)" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
          <path d={`${line} L${W},${H} L0,${H} Z`} fill={`url(#ws-${gid})`} />
          <path d={line} fill="none" stroke="var(--color-macro)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          {hover != null && <line x1={hx} x2={hx} y1="0" y2={H} stroke="var(--color-muted)" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
        </svg>
        <span aria-hidden="true" className="absolute size-1.5 -translate-1/2 rounded-full bg-macro ring-2 ring-surface" style={{ left: `${(hx / W) * 100}%`, top: `${(hy / H) * 100}%` }} />
        {hover != null && (
          <span aria-hidden="true" className={cx("pointer-events-none absolute -top-7 z-10 rounded border border-line-strong bg-raised px-1.5 py-0.5 font-mono text-[10px] whitespace-nowrap text-fg tabular-nums shadow",
            hx / W > 0.6 ? "right-0" : "left-0")}>
            {worldPeriod(points[at].p, freq)}: {worldValue(points[at].v, unit, ckey)}
          </span>
        )}
      </div>
      {axis && (
        <span aria-hidden="true" className="flex justify-between font-mono text-[11px] text-muted tabular-nums">
          <span>{worldPeriod(points[0].p, freq)}</span><span>{worldPeriod(points[points.length - 1].p, freq)}</span>
        </span>
      )}
    </div>
  );
}
