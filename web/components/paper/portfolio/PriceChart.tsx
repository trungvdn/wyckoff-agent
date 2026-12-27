"use client";

// Biểu đồ giá của mã đang chọn ở tab Danh mục: đường đóng cửa 10, 30 hoặc 90 phiên (xanh, đỏ theo giá so với vốn), đường vốn nét đứt,
// giá cuối ở mép phải. Rê chuột hoặc mũi tên trái phải để đọc từng phiên, kèm lệnh đã khớp. SVG thuần, không dựng thư viện biểu đồ.
import { useId, useState, type KeyboardEvent, type PointerEvent } from "react";
import { cx } from "@/components/ui/Card";
import { fmtBoardPrice, fmtDate, fmtDateShort, fmtInt } from "@/lib/format";
import type { PaperHolding } from "@/lib/types";
import { PRIVATE } from "./chrome";
import { Choices } from "./parts";

const SPANS = [10, 30, 90] as const;
const H = 110;

export function PriceChart({ p, span, onSpan }: { p: PaperHolding; span: number; onSpan: (n: number) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const id = useId();
  const v = p.chart.slice(-span);
  const at = hover == null ? null : v[Math.min(hover, v.length - 1)];
  const trades = at ? p.marks.filter((m) => m.date === at.date).map((m) => ` · ${m.side === "buy" ? "Mua" : "Bán"} ${fmtInt(m.quantity)} cp`).join("") : "";
  const head = (
    <div className="flex items-center justify-between gap-2">
      <p aria-live="polite" className="m-0 min-w-0 truncate text-xs text-muted tabular-nums">
        {at ? <><b className="font-semibold text-fg">{fmtBoardPrice(at.close)}</b> · {fmtDate(at.date)}<span className={PRIVATE}>{trades}</span></>
          : <><span aria-hidden="true" className="mr-1.5 inline-block w-3.5 border-t border-dashed border-muted align-middle" />Vốn {fmtBoardPrice(p.avg_cost)}</>}
      </p>
      <Choices label="Số phiên trên biểu đồ" options={SPANS} value={span} text={(n) => `${n} phiên`} onPick={(n) => { setHover(null); onSpan(n); }} />
    </div>
  );
  if (v.length < 2) return <>{head}<p className="m-0 my-2 grid h-[150px] place-items-center text-center text-sm text-muted wide:h-[137px]">Chưa có đủ dữ liệu giá của {p.symbol}.</p></>;
  const closes = v.map((c) => c.close), last = closes[closes.length - 1];
  const min = Math.min(...closes), max = Math.max(...closes);
  // Giá vốn quá xa vùng giá thì không vẽ, để đường giá không bẹp thành một vạch
  const cost = p.avg_cost != null && p.avg_cost > min * 0.6 && p.avg_cost < max * 1.6 ? p.avg_cost : null;
  const lo = Math.min(min, cost ?? min), hi = Math.max(max, cost ?? max);
  const y = (price: number) => (hi === lo ? H / 2 : 5 + (1 - (price - lo) / (hi - lo)) * (H - 10));
  const x = (i: number) => (i / (v.length - 1)) * 100;
  const line = closes.map((c, i) => `${i ? "L" : "M"}${x(i).toFixed(2)} ${y(c).toFixed(1)}`).join("");
  const top = (price: number) => `${(y(price) / H) * 100}%`;
  const i = hover == null ? null : Math.min(hover, v.length - 1);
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
  return (
    <>
      {head}
      <figure className={cx("m-0 my-2 flex gap-2", p.avg_cost != null && last < p.avg_cost ? "text-neg" : "text-pos")}>
        <div className="min-w-0 flex-1">
          <div tabIndex={0} role="img" aria-label={`Giá đóng cửa ${v.length} phiên của ${p.symbol}, từ ${fmtBoardPrice(closes[0])} tới ${fmtBoardPrice(last)}, giá vốn ${fmtBoardPrice(p.avg_cost)}`}
            onPointerMove={move} onPointerLeave={() => setHover(null)} onKeyDown={key} onBlur={() => setHover(null)}
            className="relative h-[130px] touch-pan-y rounded focus-visible:outline-2 focus-visible:outline-pos wide:h-[116px]">
            <svg aria-hidden="true" viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" className="absolute inset-0 size-full">
              <defs><linearGradient id={id} x2="0" y2="1"><stop stopColor="currentColor" stopOpacity=".22" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
              {[0.08, 0.36, 0.64, 0.92].map((k) => <line key={k} x1="0" x2="100" y1={H * k} y2={H * k} strokeDasharray="3 4" vectorEffect="non-scaling-stroke" className="stroke-line" />)}
              {cost != null && <line x1="0" x2="100" y1={y(cost)} y2={y(cost)} strokeDasharray="5 4" vectorEffect="non-scaling-stroke" className="stroke-muted" />}
              <path d={`${line}V${H}H0Z`} fill={`url(#${id})`} />
              <path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              {i != null && <line x1={x(i)} x2={x(i)} y1="0" y2={H} vectorEffect="non-scaling-stroke" className="stroke-faint" />}
            </svg>
            <span aria-hidden="true" className="absolute size-2 -translate-1/2 rounded-full bg-current" style={{ left: `${x(i ?? v.length - 1)}%`, top: top(closes[i ?? v.length - 1]) }} />
          </div>
          <div aria-hidden="true" className="mt-1 flex justify-between text-[11px] text-muted tabular-nums"><span>{fmtDateShort(v[0].date)}</span><span>{fmtDateShort(v[v.length - 1].date)}</span></div>
        </div>
        <div aria-hidden="true" className="relative h-[130px] w-10 flex-none text-xs font-semibold tabular-nums wide:h-[116px]">
          <span className="absolute left-0 -translate-y-1/2" style={{ top: top(last) }}>{fmtBoardPrice(last)}</span>
        </div>
      </figure>
    </>
  );
}
