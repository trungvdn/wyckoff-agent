"use client";

// Biểu đồ "Kết quả theo ngày mua" của Thử nắm giữ (mockup 29/12/2026): mỗi vị trí ngang là một ngày mua. Trên là kết quả cuối kỳ, dưới là
// lỗ sâu nhất trong kỳ, đỏ đậm là phần quá ngưỡng. Rê chuột để xem số, bấm hoặc phím mũi tên để chọn ngày mua. Màu chỉ từ token.
import { memo, useId, useMemo, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { useWidth } from "@/components/reading/ReadingChart";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtDate, fmtPct2, fmtPctInt, fmtRate } from "@/lib/format";
import { ticks, type HoldingData } from "@/lib/holding";
import css from "./Holding.module.css";
import { Pct } from "./Pct";

const LEFT = 46, RIGHT = 8, TOP = 10, H1 = 158, BASE = 210, H2 = 82, TIP = 194;
export const ENTRY_HEIGHT = 320;
const KEYS: Record<string, number> = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -20, PageUp: 20 };

interface Scale { x: (i: number) => number; y: (v: number) => number; z: (v: number) => number; hi: number; lo: number; deep: number }

function scaleOf(data: HoldingData, width: number): Scale {
  const hi = Math.max(...data.ret) + 3, lo = Math.min(...data.ret, 0) - 3, deep = Math.max(60, Math.ceil(-Math.min(...data.low) / 20) * 20);
  return { hi, lo, deep, x: (i) => LEFT + (i / Math.max(1, data.ret.length - 1)) * (width - LEFT - RIGHT),
    y: (v) => TOP + ((hi - v) / (hi - lo)) * H1, z: (v) => BASE - (v / deep) * H2 };
}

export function EntryChart({ data, loss, at, onPick }: { data: HoldingData; loss: number; at: number; onPick: (i: number) => void }) {
  const { ref, width } = useWidth();
  const s = useMemo(() => scaleOf(data, width), [data, width]);
  const [tip, setTip] = useState<{ i: number; left: number; top: number } | null>(null);
  const last = data.ret.length - 1, clamp = (i: number) => Math.max(0, Math.min(last, i));
  const locate = (e: MouseEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect(), pos = e.clientX - box.left;
    return { pos, top: e.clientY - box.top, i: Math.round(((pos - LEFT) / (width - LEFT - RIGHT)) * last) };
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const { pos, top, i } = locate(e);
    setTip(i < 0 || i > last ? null : { i, left: Math.max(0, Math.min(width - TIP, pos > width / 2 ? pos - TIP - 16 : pos + 16)), top: Math.min(top, 212) });
  };
  const onKey = (e: KeyboardEvent) => {
    const to = e.key === "Home" ? 0 : e.key === "End" ? last : e.key in KEYS ? at + KEYS[e.key] : null;
    if (to == null) return;
    e.preventDefault();
    onPick(clamp(to));
  };
  const shown = tip && tip.i <= last ? tip : null;
  return (
    <div ref={ref} role="slider" tabIndex={0} aria-label="Ngày mua" aria-valuemin={0} aria-valuemax={last} aria-valuenow={at}
      aria-valuetext={`Mua ngày ${fmtDate(data.days[at])}, kết quả ${fmtPct2(data.ret[at])}, lỗ sâu nhất ${fmtPct2(data.low[at])}`}
      onClick={(e) => onPick(clamp(locate(e).i))} onPointerMove={onMove} onPointerLeave={() => setTip(null)} onKeyDown={onKey}
      className={css.chart} style={{ height: ENTRY_HEIGHT }}>
      {width === 0 ? <Skeleton className="h-full w-full rounded-lg" /> : (
        <svg aria-hidden="true" width={width} height={ENTRY_HEIGHT}>
          <Layers data={data} loss={loss} width={width} s={s} />
          <path d={`M${s.x(at)} 7V169M${s.x(at)} ${BASE}V${BASE + H2}`} stroke="var(--color-pro)" strokeDasharray="3 3" />
          {[s.y(data.ret[at]), s.z(data.low[at])].map((cy, k) => <circle key={k} cx={s.x(at)} cy={cy} r={4} fill="var(--color-pro)" stroke="var(--color-bg)" strokeWidth={2} />)}
        </svg>
      )}
      {shown && (
        <div className={css.tip} style={{ left: shown.left, top: shown.top }}>
          <b>{fmtDate(data.days[shown.i])}</b>
          <div className={css.row}><span>Cuối kỳ</span><Pct value={data.ret[shown.i]} /></div>
          <div className={css.row}><span>Lỗ sâu nhất</span><Pct value={data.low[shown.i]} /></div>
        </div>
      )}
    </div>
  );
}

/** Phần không đổi khi chọn ngày hay rê chuột: lưới, hai hình, đường ngưỡng lỗ */
const Layers = memo(function Layers({ data, loss, width, s }: { data: HoldingData; loss: number; width: number; s: Scale }) {
  const id = useId(), { x, y, z } = s, right = width - RIGHT, narrow = width < 600;
  const shape = useMemo(() => {
    const line = (a: number[], g: (v: number) => number) => a.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${g(v).toFixed(1)}`).join("");
    const close = (d: string, zero: number) => `${d}L${right} ${zero}L${LEFT} ${zero}Z`;
    const ret = line(data.ret, y), low = line(data.low, z);
    return { ret, low, retArea: close(ret, y(0)), lowArea: close(low, BASE) };
  }, [data, right, x, y, z]);
  const years = useMemo(() => {
    const out: { year: number; at: number }[] = [];
    data.ret.forEach((_, i) => {
      const year = Number(data.days[i].slice(0, 4)), at = x(i);
      if (i && year === Number(data.days[i - 1].slice(0, 4))) return;
      if (narrow ? (i > 0 && at < 82) || year % 2 : !i) return;
      if (at <= width - 20) out.push({ year, at });
    });
    return out;
  }, [data, x, narrow, width]);
  const layer = (color: string, line: string, area: string, clip: string | null, opacity: number) => (
    <g clipPath={clip ? `url(#${id}${clip})` : undefined}>
      <path d={area} fill={color} opacity={opacity} />
      <path d={line} fill="none" stroke={color} strokeWidth={1.35} strokeLinejoin="round" />
    </g>
  );
  return (
    <>
      <defs>
        <clipPath id={`${id}u`}><rect width={width} height={y(0)} /></clipPath>
        <clipPath id={`${id}d`}><rect width={width} y={y(0)} height={H1} /></clipPath>
        <clipPath id={`${id}o`}><rect width={width} y={z(-loss)} height={90} /></clipPath>
      </defs>
      {years.map((t) => <g key={t.year}><path d={`M${t.at} 8V168M${t.at} ${BASE}V${BASE + H2}`} stroke="var(--l)" /><text x={t.at} y={314} textAnchor="middle">{t.year}</text></g>)}
      {ticks(s.lo, s.hi, 5).map((t) => <g key={t}><path d={`M${LEFT} ${y(t)}H${right}`} stroke={t ? "var(--l)" : "var(--m)"} /><text x={40} y={y(t) + 4} textAnchor="end">{fmtRate(t)}</text></g>)}
      {[0, -s.deep / 2, -s.deep].map((t) => <g key={t}><path d={`M${LEFT} ${z(t)}H${right}`} stroke="var(--l)" /><text x={40} y={z(t) + 4} textAnchor="end">{fmtRate(t + 0)}</text></g>)}
      {layer("var(--color-pos)", shape.ret, shape.retArea, "u", 0.19)}
      {layer("var(--loss)", shape.ret, shape.retArea, "d", 0.23)}
      <text x={0} y={197}>Lỗ sâu nhất trong kỳ</text>
      <text x={right} y={197} textAnchor="end">Ngưỡng −{fmtPctInt(loss)}</text>
      {layer("var(--loss)", shape.low, shape.lowArea, null, 0.19)}
      {layer("var(--loss)", shape.low, shape.lowArea, "o", 0.68)}
      <path d={`M${LEFT} ${z(-loss)}H${right}`} stroke="var(--color-pro)" strokeDasharray="5 4" />
    </>
  );
});
