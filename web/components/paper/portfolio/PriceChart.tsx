"use client";

// Biểu đồ của mã đang mở ở bảng Vị thế: đường đóng cửa 10, 30 hoặc 90 phiên, cột khối lượng, đường giá vốn nét đứt, giá đang dùng ở mép
// phải. Rê chuột hoặc mũi tên trái phải để đọc từng phiên, kèm lệnh đã khớp. SVG thuần, vị trí ngang theo % nên không cần đo khung.
import { Fragment, useId, useState, type KeyboardEvent, type PointerEvent } from "react";
import { cx } from "@/components/ui/Card";
import { fmtBoardPrice, fmtDate, fmtDateShort, fmtDec2, fmtInt } from "@/lib/format";
import type { PaperHolding } from "@/lib/types";
import { pnlTone } from "../labels";
import { PRIVATE } from "./chrome";
import css from "./Portfolio.module.css";

export const SPANS = [10, 30, 90] as const;
const H = 230, TOP = 12, LOW = 147, BASE = 206, VOLUME = 38;
/** Nhãn và đường giá đang dùng, theo giá so với giá vốn. */
const LAST: Record<string, { tag: string; line: string }> = {
  "text-pos": { tag: "bg-pos text-on-pos", line: "stroke-pos/60" }, "text-neg": { tag: "bg-neg text-on-neg", line: "stroke-neg/60" },
};
/** Khối lượng một phiên: từ 1 triệu ghi hai số lẻ "3,33 tr", dưới đó đủ số. */
const volumeText = (v: number | null) => (v == null ? "—" : v >= 1e6 ? `${fmtDec2(v / 1e6)} tr` : fmtInt(v));

export function PriceChart({ p, span }: { p: PaperHolding; span: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const id = useId();
  const v = p.chart.slice(-span), n = v.length;
  if (n < 2) return <p className={css.noChart}>Chưa có đủ dữ liệu giá của {p.symbol}.</p>;
  const closes = v.map((c) => c.close), last = closes[n - 1];
  const min = Math.min(...closes), max = Math.max(...closes);
  // Giá vốn quá xa vùng giá thì chỉ ghim nhãn ở mép trên hoặc dưới, để đường giá không bẹp thành một vạch
  const cost = p.avg_cost, room = (max - min || max * 0.02) * 1.5;
  const near = cost != null && cost < max + room && cost > min - room;
  const lo = near ? Math.min(min, cost) : min, hi = near ? Math.max(max, cost) : max;
  const y = (price: number) => (hi === lo ? (TOP + LOW) / 2 : TOP + ((hi - price) / (hi - lo)) * (LOW - TOP));
  const x = (i: number) => ((i + 0.5) / n) * 100;
  const at = (i: number) => `${x(i)}%`;
  const costY = cost == null ? null : near ? y(cost) : cost > hi ? TOP : LOW;
  const line = closes.map((c, i) => `${i ? "L" : "M"}${x(i).toFixed(3)} ${y(c).toFixed(1)}`).join("");
  const most = Math.max(1, ...v.map((c) => c.volume ?? 0));
  const grid = hi === lo ? [hi] : [0, 1, 2, 3, 4].map((j) => lo + ((hi - lo) * j) / 4);
  const picked = Math.min(hover ?? n - 1, n - 1), bar = v[picked];
  const trades = hover == null ? "" : p.marks.filter((m) => m.date === bar.date).map((m) => ` · ${m.side === "buy" ? "Mua" : "Bán"} ${fmtInt(m.quantity)} cp`).join("");
  const tone = LAST[cost == null ? "" : pnlTone(last - cost)] ?? { tag: "bg-hold-seg-on text-hold-fg", line: "stroke-hold-muted" };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setHover(Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - r.left) / (r.width - 57)) * n))));
  };
  const key = (e: KeyboardEvent) => {
    const d = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (!d) return;
    e.preventDefault();
    setHover(Math.min(n - 1, Math.max(0, picked + d)));
  };
  const ticks = (count: number, className: string) => (
    <g className={className}>
      {[...new Set(Array.from({ length: count }, (_, j) => Math.round((j * (n - 1)) / (count - 1))))].map((k) => (
        <Fragment key={k}>
          <line x1={at(k)} x2={at(k)} y1={TOP - 6} y2={BASE} className="stroke-hold-line" />
          <text x={k ? at(k) : 0} y={H - 6} textAnchor={k === 0 ? "start" : k === n - 1 ? "end" : "middle"}>{fmtDateShort(v[k].date)}</text>
        </Fragment>
      ))}
    </g>
  );
  return (
    <div>
      <div className={css.readout}>
        <p aria-live="polite" className="m-0">{fmtDateShort(bar.date)} · Đóng cửa {fmtBoardPrice(bar.close)}<span className={PRIVATE}>{trades}</span></p>
        <p className="m-0">KL {volumeText(bar.volume)}</p>
      </div>
      <div tabIndex={0} role="img" className={css.plot} onPointerMove={move} onPointerLeave={() => setHover(null)} onKeyDown={key} onBlur={() => setHover(null)}
        aria-label={`Giá đóng cửa và khối lượng ${n} phiên của ${p.symbol}, từ ${fmtBoardPrice(closes[0])} (${fmtDate(v[0].date)}) tới ${fmtBoardPrice(last)}, giá vốn ${fmtBoardPrice(cost)}`}>
        <svg aria-hidden="true">
          <defs><linearGradient id={id} x2="0" y2="1"><stop className="[stop-color:var(--color-hold-accent)]" stopOpacity=".28" /><stop offset="1" className="[stop-color:var(--color-hold-accent)]" stopOpacity="0" /></linearGradient></defs>
          {grid.map((g) => <line key={g} x1="0" x2="100%" y1={y(g)} y2={y(g)} strokeDasharray="2 3" className="stroke-hold-inset-line" />)}
          {ticks(6, css.ticksMany)}{ticks(4, css.ticksFew)}
          {v.map((c, i) => c.volume != null && c.volume > 0 && (
            <rect key={c.date} x={`${x(i) - 32 / n}%`} width={`${64 / n}%`} y={BASE - Math.max(1, (c.volume / most) * VOLUME)} height={Math.max(1, (c.volume / most) * VOLUME)} rx="1" className={c.up === false ? "fill-neg/45" : "fill-pos/45"} />
          ))}
          {near && costY != null && <line x1="0" x2="100%" y1={costY} y2={costY} strokeDasharray="5 5" className={cx("stroke-hold-cost", PRIVATE)} />}
          <svg viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" width="100%" height={H}>
            <path d={`${line}V${LOW + 3}H${x(0)}Z`} fill={`url(#${id})`} />
            <path d={line} fill="none" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" className="stroke-hold-accent" />
          </svg>
          <line x1="0" x2="100%" y1={y(last)} y2={y(last)} strokeDasharray="3 4" className={tone.line} />
          {hover != null && (
            <>
              <line x1={at(picked)} x2={at(picked)} y1="0" y2={BASE} strokeDasharray="4 3" className="stroke-hold-muted" />
              <circle cx={at(picked)} cy={y(bar.close)} r="3.5" className="fill-hold-fg" />
            </>
          )}
        </svg>
        {cost != null && costY != null && <span aria-hidden="true" className={cx(css.costTag, PRIVATE)} style={{ top: costY }}>Vốn {fmtBoardPrice(cost)}{near ? "" : cost > hi ? " ↑" : " ↓"}</span>}
        <div aria-hidden="true" className={css.side}>
          {grid.map((g) => Math.abs(y(g) - y(last)) > 17 && (!near || costY == null || Math.abs(y(g) - costY) > 16) && <span key={g} style={{ top: y(g) }}>{fmtBoardPrice(g)}</span>)}
          <span className={cx(css.last, tone.tag)} style={{ top: y(last) }}>{fmtBoardPrice(last)}</span>
        </div>
      </div>
    </div>
  );
}
