"use client";

// Biểu đồ "Mua vào từng ngày thì sao" của Thử nắm giữ: mỗi vị trí ngang là một ngày mua. Trên là kết quả lúc bán, dưới là lúc lỗ
// sâu nhất khi đang giữ, đỏ đậm là phần quá mức chịu được. Rê, chạm hoặc phím mũi tên để chọn ngày mua. Màu chỉ từ token.
import { memo, useId, useMemo, type KeyboardEvent, type PointerEvent } from "react";
import { useWidth } from "@/components/reading/ReadingChart";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtDate, fmtPct, fmtPctInt, fmtSignedPctInt } from "@/lib/format";
import { ticks, type HoldingData } from "@/lib/holding";

const LEFT = 52, RIGHT = 10, TOP = 22, H1 = 168, GAP = 34, H2 = 150, BASE = TOP + H1 + GAP;
export const ENTRY_HEIGHT = BASE + H2 + 26;
const KEYS: Record<string, number> = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -20, PageUp: 20 };

interface Scale { x: (i: number) => number; y: (v: number) => number; z: (v: number) => number; hi: number; lo: number; deep: number }

function scaleOf(data: HoldingData, width: number): Scale {
  const hi = Math.max(10, ...data.ret), lo = Math.min(-10, ...data.ret), deep = Math.min(-12, ...data.low);
  return { hi, lo, deep, x: (i) => LEFT + (i / Math.max(1, data.ret.length - 1)) * (width - LEFT - RIGHT),
    y: (v) => TOP + ((hi - v) / (hi - lo)) * H1, z: (v) => BASE + (v / deep) * H2 };
}

export function EntryChart({ data, loss, at, onPick }: { data: HoldingData; loss: number; at: number; onPick: (i: number) => void }) {
  const { ref, width } = useWidth();
  const s = useMemo(() => scaleOf(data, width), [data, width]);
  const last = data.ret.length - 1;
  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const left = e.currentTarget.getBoundingClientRect().left;
    onPick(Math.max(0, Math.min(last, Math.round(((e.clientX - left - LEFT) / (width - LEFT - RIGHT)) * last))));
  };
  const onKey = (e: KeyboardEvent) => {
    const to = e.key === "Home" ? 0 : e.key === "End" ? last : e.key in KEYS ? at + KEYS[e.key] : null;
    if (to == null) return;
    e.preventDefault();
    onPick(Math.max(0, Math.min(last, to)));
  };
  return (
    <div ref={ref} role="slider" tabIndex={0} aria-label="Ngày mua" aria-valuemin={0} aria-valuemax={last} aria-valuenow={at}
      aria-valuetext={`Mua ngày ${fmtDate(data.days[at])}, kết quả ${fmtPct(data.ret[at])}, lúc sâu nhất ${fmtPct(data.low[at])}`}
      onPointerMove={pick} onPointerDown={pick} onKeyDown={onKey}
      className="relative cursor-crosshair touch-pan-y rounded" style={{ height: ENTRY_HEIGHT }}>
      {width === 0 ? <Skeleton className="h-full w-full rounded-lg" /> : (
        <svg aria-hidden="true" width={width} height={ENTRY_HEIGHT} className="block text-xs tabular-nums select-none">
          <Layers data={data} loss={loss} width={width} s={s} />
          <line x1={s.x(at)} x2={s.x(at)} y1={TOP} y2={BASE + H2} stroke="var(--color-fg)" />
          {[s.y(data.ret[at]), s.z(data.low[at])].map((cy, k) => <circle key={k} cx={s.x(at)} cy={cy} r={4.5} fill="var(--color-fg)" stroke="var(--color-bg)" strokeWidth={2} />)}
        </svg>
      )}
    </div>
  );
}

/** Phần không đổi khi rê chuột: lưới, hai hình, đường mức chịu được */
const Layers = memo(function Layers({ data, loss, width, s }: { data: HoldingData; loss: number; width: number; s: Scale }) {
  const id = useId(), { x, y, z } = s, n = data.ret.length;
  const shape = useMemo(() => {
    const line = data.ret.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");
    return { line, area: `${line}L${x(n - 1)} ${y(0)}L${LEFT} ${y(0)}Z`,
      low: `M${LEFT} ${BASE}${data.low.map((v, i) => `L${x(i).toFixed(1)} ${z(v).toFixed(1)}`).join("")}L${x(n - 1)} ${BASE}Z` };
  }, [data, n, x, y, z]);
  const years = useMemo(() => {
    const out: { year: string; i: number }[] = [];
    for (let i = 1; i < n; i++) if (data.days[i].slice(0, 4) !== data.days[i - 1].slice(0, 4)) out.push({ year: data.days[i].slice(0, 4), i });
    return out;
  }, [data, n]);
  const every = Math.max(1, Math.ceil((years.length * 46) / (width - LEFT))), right = width - RIGHT, cut = z(Math.max(-loss, s.deep));
  const grid = (t: number) => (t ? "var(--color-grid)" : "var(--color-line-strong)");
  return (
    <>
      <defs>
        <clipPath id={`${id}u`}><rect x={LEFT} y={0} width={width} height={y(0)} /></clipPath>
        <clipPath id={`${id}d`}><rect x={LEFT} y={y(0)} width={width} height={TOP + H1 - y(0) + 2} /></clipPath>
        <clipPath id={`${id}o`}><rect x={LEFT} y={cut} width={width} height={BASE + H2 - cut + 1} /></clipPath>
      </defs>
      {years.map(({ year, i }, k) => (
        <g key={year}>
          <line x1={x(i)} x2={x(i)} y1={TOP} y2={BASE + H2} stroke="var(--color-grid)" />
          {k % every === 0 && x(i) < width - 24 && x(i) > LEFT - 4 && <text x={x(i)} y={BASE + H2 + 18} textAnchor="middle" className="fill-muted">{year}</text>}
        </g>
      ))}
      {ticks(s.lo, s.hi, 4).map((t) => <g key={t}><line x1={LEFT} x2={right} y1={y(t)} y2={y(t)} stroke={grid(t)} /><text x={LEFT - 8} y={y(t) + 4} textAnchor="end" className="fill-muted">{fmtSignedPctInt(t)}</text></g>)}
      {ticks(s.deep, 0, 3).map((t) => <g key={t}><line x1={LEFT} x2={right} y1={z(t)} y2={z(t)} stroke={grid(t)} /><text x={LEFT - 8} y={z(t) + 4} textAnchor="end" className="fill-muted">{fmtSignedPctInt(t)}</text></g>)}
      <text x={LEFT} y={13} className="fill-fg-2">Kết quả lúc bán</text>
      <text x={LEFT} y={BASE - 9} className="fill-fg-2">{width < 420 ? "Lúc lỗ sâu nhất, đỏ đậm là quá" : "Lúc lỗ sâu nhất khi đang giữ, đỏ đậm là quá mức"} {fmtPctInt(loss)}</text>
      {(["pos", "neg"] as const).map((c) => (
        <g key={c} clipPath={`url(#${id}${c === "pos" ? "u" : "d"})`}>
          <path d={shape.area} fill={`var(--color-${c})`} opacity={0.16} />
          <path d={shape.line} fill="none" stroke={`var(--color-${c})`} strokeWidth={1.6} strokeLinejoin="round" />
        </g>
      ))}
      <path d={shape.low} fill="var(--color-neg-dim)" opacity={0.6} />
      {-loss > s.deep && (
        <>
          <path d={shape.low} fill="var(--color-neg)" clipPath={`url(#${id}o)`} />
          <line x1={LEFT} x2={right} y1={z(-loss)} y2={z(-loss)} stroke="var(--color-fg)" strokeWidth={1.5} strokeDasharray="6 4" />
        </>
      )}
    </>
  );
});
