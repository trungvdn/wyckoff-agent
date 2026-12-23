"use client";

// Biểu đồ của tab Chỉ số: một đường (lãi suất điều hành vẽ bậc thang), trung vị nét đứt, ghi thẳng mức cao nhất và thấp
// nhất. Chỉ số đặt cạnh nằm ở ô riêng bên dưới, cùng trục thời gian: không bao giờ hai trục trên một ô. Thấp nhất, trung vị,
// cao nhất lấy từ API (wyckoff/macro_lab.py `windows`).
import { useMemo } from "react";
import { macroPeriodShort } from "@/lib/macro";
import { labUnit, labValue, monthIndex, type LabSeries, type LabWindow } from "@/lib/macroLab";
import { Tx, linePath, niceTicks, tickText, useScrub, useWidth } from "./kit";

const AXIS = 58, TOP = 12, FOOT = 26, CMP_H = 110;
const scale = (unit: string) => (unit === "triệu USD" ? 1000 : 1);

interface Pane { path: string; y: (v: number) => number; ticks: { y: number; text: string; zero: boolean }[] }
function pane(pts: [string, number][], s: LabSeries, x: (p: string) => number, top: number, height: number, count: number): Pane {
  const k = scale(s.unit), vs = pts.map((p) => p[1] / k);
  const lo = Math.min(...vs), hi = Math.max(...vs), pad = (hi - lo) * 0.08 || Math.max(Math.abs(hi) * 0.05, 0.5);   // chuỗi đi ngang vẫn cần thang đọc được
  const a = lo - pad, b = hi + pad;
  let scaled = niceTicks(a, b, count);
  const seen = () => scaled.ticks.filter((t) => t >= a && t <= b);
  for (let c = count + 1; seen().length < 2 && c < count + 8; c++) scaled = niceTicks(a, b, c);      // một vạch thì không đọc được thang
  const ticks = seen(), step = scaled.step;
  const y = (v: number) => top + ((b - v / k) / (b - a)) * height;
  const line: [number, number][] = [];
  pts.forEach((p, i) => { if (s.stairs && i) line.push([x(p[0]), y(pts[i - 1][1])]); line.push([x(p[0]), y(p[1])]); });
  return { path: linePath(line), y, ticks: ticks.map((t) => ({ y: y(t * k), text: tickText(t, step), zero: Math.abs(t) < step / 1e3 })) };
}

export function LabChart({ s, win, cmp, tall }: { s: LabSeries; win: LabWindow; cmp: LabSeries | null; tall: number | null }) {
  const [ref, w] = useWidth();
  const pts = useMemo(() => s.points.slice(win.start), [s, win]);
  const n = pts.length, m0 = monthIndex(pts[0][0]), m1 = monthIndex(pts[n - 1][0]);
  const R = Math.max(1, w - AXIS);
  const g = useMemo(() => {
    const x = (p: string) => ((monthIndex(p) - m0) / Math.max(1, m1 - m0)) * R;
    const H = tall ?? (cmp ? 300 : 380);
    const main = pane(pts, s, x, TOP + 10, H - TOP - FOOT - 24, 5);
    const other = cmp ? cmp.points.filter((p) => { const m = monthIndex(p[0]); return m >= m0 && m <= m1; }) : [];
    const second = cmp && other.length > 1 ? { pts: other, ...pane(other, cmp, x, H + 26, CMP_H, 2) } : null;
    const h = second ? H + 26 + CMP_H + 10 + FOOT : H;
    // nhãn thời gian: theo năm khi khoảng dài, theo kỳ khi khoảng ngắn
    const labels: { x: number; text: string }[] = [];
    if (m1 - m0 > 30) {
      const y0 = Math.floor(m0 / 12) + 1, y1 = Math.floor(m1 / 12), every = Math.max(1, Math.ceil((y1 - y0 + 1) / (R < 540 ? 4 : 9)));
      for (let y = y0; y <= y1; y += every) labels.push({ x: ((y * 12 - m0) / Math.max(1, m1 - m0)) * R, text: String(y) });
    } else {
      const every = Math.max(1, Math.ceil(n / (R < 540 ? 4 : 7)));
      for (let i = 0; i < n; i += every) labels.push({ x: x(pts[i][0]), text: macroPeriodShort(pts[i][0], s.freq) });
    }
    return { x, main, second, h, H, labels: labels.filter((l) => l.x < R - 4) };
  }, [pts, s, cmp, tall, m0, m1, R, n]);

  // chỉ số đặt cạnh ở kỳ đang dò: đúng kỳ đó, hoặc kỳ gần nhất trước đó (quý đặt cạnh tháng)
  const beside = (i: number) => g.second?.pts.filter((p) => p[0] <= pts[i][0]).at(-1) ?? null;
  const text = (i: number) => {
    const o = beside(i);
    const own = `${macroPeriodShort(pts[i][0], s.freq)}: ${labValue(pts[i][1], s.unit, s.key)}`
      + (s.aggregation ? ` (${s.aggregation}${s.partial && i === n - 1 ? ", tạm tính" : ""})` : "");
    if (!cmp || !o) return own;
    const when = o[0] === pts[i][0] ? "" : ` ${macroPeriodShort(o[0], cmp.freq)}`;
    return `${own}. ${cmp.short}${when} ${labValue(o[1], cmp.unit, cmp.key)}`;
  };
  const { at, cur, props } = useScrub(n, (i) => g.x(pts[i][0]), text, `Diễn biến ${s.short}`);
  const cx0 = g.x(pts[cur][0]), other = beside(cur);
  const flat = win.min.value === win.max.value;
  const end = (px: number) => (px < 40 ? "start" : px > R - 40 ? "end" : "middle") as "start" | "end" | "middle";
  const last = pts[n - 1][0], hx = g.x(win.max.period), lx = g.x(win.min.period), my = g.main.y(win.median);
  const bare = (v: number) => tickBare(v, s);
  return (
    <>
      <p className="m-0 mb-2.5 min-h-[22px] text-sm leading-[22px] text-fg-2 tabular-nums">{text(cur)}</p>
      <div ref={ref} style={{ height: g.h }}>
        {w > 0 && (
          <svg width={w} height={g.h} {...props}>
            {[g.main, ...(g.second ? [g.second] : [])].flatMap((p, k) => p.ticks.map((t) => (
              <g key={`${k}-${t.y}`}>
                <line x1="0" x2={R} y1={t.y} y2={t.y} stroke={t.zero ? "var(--color-line-strong)" : "var(--color-line)"} />
                <Tx x={R + 10} y={t.y + 4}>{t.text}</Tx>
              </g>
            )))}
            {!flat && <line x1="0" x2={R} y1={my} y2={my} stroke="var(--color-muted)" strokeDasharray="4 4" />}
            {at != null && <line x1={cx0} x2={cx0} y1={TOP - 4} y2={g.h - FOOT + 4} stroke="var(--color-line-strong)" />}
            <path d={g.main.path} fill="none" stroke="var(--color-macro)" strokeWidth="2" strokeLinejoin="round" />
            {!flat && w > 600 && <Tx x={4} y={my - 6} halo>{`Trung vị ${bare(win.median)}`}</Tx>}
            {!flat && win.max.period !== last && <Tx x={hx} y={g.main.y(win.max.value) - 8} a={end(hx)} tone="fill-fg-2" halo>{bare(win.max.value)}</Tx>}
            {!flat && win.min.period !== last && <Tx x={lx} y={g.main.y(win.min.value) + 17} a={end(lx)} tone="fill-fg-2" halo>{bare(win.min.value)}</Tx>}
            <circle cx={cx0} cy={g.main.y(pts[cur][1])} r="5" fill="var(--color-fg)" stroke="var(--color-bg)" strokeWidth="2" />
            {g.second && cmp && (
              <>
                <Tx x={0} y={g.H + 12} tone="fill-fg-2" bold>{`${cmp.short}, ${labUnit(cmp.unit)}`}</Tx>
                <path d={g.second.path} fill="none" stroke="var(--color-macro-cmp)" strokeWidth="2" strokeLinejoin="round" />
                {other && <circle cx={g.x(other[0])} cy={g.second.y(other[1])} r="4.5" fill="var(--color-fg)" stroke="var(--color-bg)" strokeWidth="2" />}
              </>
            )}
            {g.labels.map((l) => <Tx key={l.text} x={l.x} y={g.h - 5} a={l.x < 16 ? "start" : "middle"}>{l.text}</Tx>)}
          </svg>
        )}
      </div>
      {cmp && !g.second && <p className="m-0 mt-2 text-[13px] text-muted">{cmp.short} chưa có đủ số trong khoảng đang xem để vẽ cạnh.</p>}
    </>
  );
}

/** Giá trị không kèm đơn vị, để ghi trên biểu đồ và dưới dải vị trí. */
export function tickBare(v: number, s: { key: string; unit: string }): string {
  return labValue(v, s.unit, s.key).replace(/ .*$/, "");
}

/** Mỗi vạch một kỳ, xếp từ thấp tới cao trên cùng thang với giá trị; vạch cao là kỳ mới nhất. */
export function PositionStrip({ s, win }: { s: LabSeries; win: LabWindow }) {
  const vs = s.points.slice(win.start).map((p) => p[1]), lo = win.min.value, r = win.max.value - lo;
  const last = vs[vs.length - 1];
  const at = (v: number) => (r ? `calc(${((v - lo) / r) * 100}% - 1px)` : "50%");
  const foot = (e: { period: string; value: number }) => `${tickBare(e.value, s)} (${macroPeriodShort(e.period, s.freq)})`;
  return (
    <section aria-label="Vị trí trong khoảng" className="flex flex-col">
      <h3 className="m-0 text-base font-semibold text-fg tabular-nums">
        {win.above == null ? "Không đổi trong cả khoảng đang xem" : `Kỳ mới nhất cao hơn ${win.above}% số kỳ khác trong khoảng đang xem`}
      </h3>
      <p className="m-0 mt-1 text-[13px] text-muted">Mỗi vạch là một kỳ, xếp từ thấp tới cao. Vạch cao màu xanh là kỳ mới nhất.</p>
      <div aria-hidden="true" className="relative mt-3.5 h-9">
        <span className="absolute inset-x-0 top-[26px] h-px bg-line-strong" />
        {vs.slice(0, -1).map((v, i) => <span key={i} className="absolute top-3.5 h-3 w-0.5 bg-muted opacity-45" style={{ left: at(v) }} />)}
        <span className="absolute top-0.5 h-6 w-1 bg-macro" style={{ left: at(last) }} />
      </div>
      <div className="flex justify-between gap-3 text-[13px] text-fg-2 tabular-nums">
        <span>Thấp nhất {foot(win.min)}</span>
        <span className="max-sm:hidden">Trung vị {tickBare(win.median, s)}</span>
        <span className="text-right">Cao nhất {foot(win.max)}</span>
      </div>
    </section>
  );
}
