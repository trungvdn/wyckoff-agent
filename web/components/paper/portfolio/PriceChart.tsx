"use client";

// Đóng cửa 60 phiên của một mã với giá vốn và hai mức chốt; vạch đánh dấu phiên mua, bán. Rê chuột hoặc mũi tên trái phải để
// đọc giá từng phiên. SVG thuần: phần chi tiết mở ra đóng vào liên tục nên không dựng thư viện biểu đồ.
import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { cx } from "@/components/ui/Card";
import { fmtBoardPrice, fmtDate, fmtInt } from "@/lib/format";
import type { PaperHolding } from "@/lib/types";

const H = 160;
const LABEL_GAP = 11;    // % chiều cao tối thiểu giữa hai nhãn mức để không đè nhau

export function PriceChart({ p }: { p: PaperHolding }) {
  const [hover, setHover] = useState<number | null>(null);
  const v = p.chart;
  if (v.length < 2) return <p className="m-0 grid h-[218px] place-items-center text-sm text-muted">Chưa có đủ dữ liệu giá của {p.symbol}.</p>;
  const levels = ([
    ["Giá vốn", p.avg_cost, "bg-muted", "stroke-muted"], ["Chốt lỗ", p.loss?.trigger, "bg-neg", "stroke-neg"], ["Chốt lãi", p.profit?.trigger, "bg-pos", "stroke-pos"],
  ] as const).filter((l): l is typeof l & { 1: number } => l[1] != null);
  const closes = v.map((c) => c.close);
  // Mức quá xa vùng giá thì không vẽ, để đường giá không bẹp thành một vạch
  const min = Math.min(...closes), max = Math.max(...closes);
  const near = levels.filter((l) => l[1] > min * 0.7 && l[1] < max * 1.4);
  const lo = Math.min(min, ...near.map((l) => l[1])) * 0.99, hi = Math.max(max, ...near.map((l) => l[1])) * 1.01;
  const y = (price: number) => 4 + (1 - (price - lo) / (hi - lo)) * (H - 8);
  const x = (i: number) => (i / (v.length - 1)) * 100;
  const tags = near.map((l) => ({ l, top: (y(l[1]) / H) * 100 })).sort((a, b) => a.top - b.top);
  tags.forEach((t, i) => { if (i) t.top = Math.max(t.top, tags[i - 1].top + LABEL_GAP); });
  const over = tags.length ? Math.max(0, tags[tags.length - 1].top - 97) : 0;
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setHover(Math.min(v.length - 1, Math.max(0, Math.round(((e.clientX - r.left) / r.width) * (v.length - 1)))));
  };
  const key = (e: KeyboardEvent) => {
    const d = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (!d) return;
    e.preventDefault();
    setHover((h) => Math.min(v.length - 1, Math.max(0, (h ?? v.length - 1) + d)));
  };
  const i = hover ?? v.length - 1;
  const marks = p.marks.map((m) => ({ ...m, i: v.findIndex((c) => c.date === m.date) })).filter((m) => m.i >= 0);
  const here = marks.filter((m) => m.i === i);
  return (
    <figure className="m-0 flex min-w-0 flex-col gap-2">
      <div className="flex gap-3">
        <div tabIndex={0} role="img" aria-label={`Giá đóng cửa ${v.length} phiên của ${p.symbol}, từ ${fmtBoardPrice(closes[0])} tới ${fmtBoardPrice(closes[closes.length - 1])}`}
          onPointerMove={move} onPointerLeave={() => setHover(null)} onKeyDown={key} onBlur={() => setHover(null)}
          className="relative h-[180px] min-w-0 flex-1 touch-pan-y rounded focus-visible:outline-2 focus-visible:outline-pos">
          <svg aria-hidden="true" viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
            {near.map((l) => <line key={l[0]} x1="0" x2="100" y1={y(l[1])} y2={y(l[1])} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" className={l[3]} />)}
            <polyline fill="none" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" className="stroke-fg"
              points={closes.map((c, k) => `${x(k)},${y(c)}`).join(" ")} />
            {hover != null && <line x1={x(hover)} x2={x(hover)} y1="0" y2={H} vectorEffect="non-scaling-stroke" className="stroke-faint" />}
          </svg>
          {marks.map((m) => (
            <span key={`${m.date}${m.side}`} aria-hidden="true" className={cx("absolute -translate-x-1/2 text-xs leading-none", m.side === "buy" ? "text-pos" : "-translate-y-full text-neg")}
              style={{ left: `${x(m.i)}%`, top: `calc(${(y(closes[m.i]) / H) * 100}% + ${m.side === "buy" ? 6 : -6}px)` }}>{m.side === "buy" ? "▲" : "▼"}</span>
          ))}
          {hover != null && <span aria-hidden="true" className="absolute size-2.5 -translate-1/2 rounded-full border-2 border-sunken bg-fg" style={{ left: `${x(hover)}%`, top: `${(y(closes[hover]) / H) * 100}%` }} />}
        </div>
        <div aria-hidden="true" className="relative w-[104px] flex-none text-xs max-sm:hidden">
          {tags.map(({ l, top }) => (
            <span key={l[0]} className="absolute left-0 flex -translate-y-1/2 items-center gap-1.5 whitespace-nowrap text-fg-2" style={{ top: `${top - over}%` }}>
              <span aria-hidden="true" className={cx("size-2 rounded-[2px]", l[2])} />{l[0]} <span className="font-mono tabular-nums">{fmtBoardPrice(l[1])}</span>
            </span>
          ))}
        </div>
      </div>
      <p className="m-0 flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-2 sm:sr-only">
        {near.map((l) => <span key={l[0]} className="inline-flex items-center gap-1.5"><span aria-hidden="true" className={cx("size-2 rounded-[2px]", l[2])} />{l[0]} <span className="font-mono tabular-nums">{fmtBoardPrice(l[1])}</span></span>)}
      </p>
      <figcaption aria-live="polite" className="min-h-5 text-xs text-muted tabular-nums">
        {fmtDate(v[i].date)}: đóng cửa {fmtBoardPrice(v[i].close)}
        {here.map((m) => ` · ${m.side === "buy" ? "Mua" : "Bán"} ${fmtInt(m.quantity)} cp giá ${fmtBoardPrice(m.price)}`)}
      </figcaption>
    </figure>
  );
}
