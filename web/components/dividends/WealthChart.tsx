"use client";

// Biểu đồ Giá trị tài sản của Cổ tức hay gửi tiết kiệm: đường cổ phiếu và cổ tức (có vùng tô), đường sổ tiết kiệm. Rê, chạm hoặc phím
// mũi tên để đọc từng ngày; phần đọc được bằng chữ ở ba số đầu thẻ và bảng từng năm. Màu chỉ từ token.
import { memo, useId, useMemo, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useWidth } from "@/components/reading/ReadingChart";
import { Skeleton } from "@/components/ui/Skeleton";
import type { DividendCompare } from "@/lib/dividends";
import { fmtCompactVnd, fmtDate, fmtMoney, fmtMonthYear } from "@/lib/format";
import { ticks } from "@/lib/holding";

const RIGHT = 9, TOP = 14, BOTTOM = 252, TIP = 216;
export const WEALTH_HEIGHT = 286;
const KEYS: Record<string, number> = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -20, PageUp: 20 };

interface Scale { x: (i: number) => number; y: (share: number) => number; left: number; marks: { vnd: number; label: string }[] }

export function WealthChart({ view, capital }: { view: DividendCompare; capital: number }) {
  const { ref, width } = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const { days, stock, bank } = view.series, last = days.length - 1, at = Math.min(hover ?? last, last);
  const s = useMemo<Scale>(() => {
    const lo = Math.min(...stock, ...bank), hi = Math.max(...stock, ...bank);
    const marks = ticks(lo * capital, hi * capital, 4).map((vnd) => ({ vnd, label: fmtCompactVnd(vnd, true) }));
    const left = Math.max(62, 14 + 7.2 * Math.max(...marks.map((m) => m.label.length)));          // vốn nhỏ: nhãn "800.000 đ" dài hơn "80 tr"
    return { left, marks, x: (i) => left + (i / Math.max(1, last)) * (width - left - RIGHT), y: (v) => BOTTOM - ((v - lo) / (hi - lo || 1)) * (BOTTOM - TOP) };
  }, [stock, bank, last, width, capital]);
  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const left = e.currentTarget.getBoundingClientRect().left;
    setHover(Math.max(0, Math.min(last, Math.round(((e.clientX - left - s.left) / (width - s.left - RIGHT)) * last))));
  };
  const onKey = (e: KeyboardEvent) => {
    const to = e.key === "Home" ? 0 : e.key === "End" ? last : e.key in KEYS ? at + KEYS[e.key] : null;
    if (to == null) return;
    e.preventDefault();
    setHover(Math.max(0, Math.min(last, to)));
  };
  const money = { stock: fmtMoney(stock[at] * capital), bank: fmtMoney(bank[at] * capital) };
  const cx = s.x(at);
  return (
    <div ref={ref} role="slider" tabIndex={0} aria-label="Giá trị tài sản theo ngày" aria-valuemin={0} aria-valuemax={last} aria-valuenow={at}
      aria-valuetext={`${fmtDate(days[at])}: ${view.symbol} ${money.stock}, tiết kiệm ${money.bank}`}
      onPointerMove={pick} onPointerDown={pick} onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)} onBlur={() => setHover(null)} onKeyDown={onKey}
      className="relative cursor-crosshair touch-pan-y rounded" style={{ height: WEALTH_HEIGHT }}>
      {width === 0 ? <Skeleton className="h-full w-full rounded-lg" /> : (
        <svg aria-hidden="true" width={width} height={WEALTH_HEIGHT} className="block text-xs tabular-nums select-none">
          <Lines view={view} capital={capital} width={width} s={s} />
          {hover != null && <line x1={cx} x2={cx} y1={TOP - 4} y2={BOTTOM} stroke="var(--color-muted)" strokeDasharray="3 3" />}
          <circle cx={cx} cy={s.y(bank[at])} r={5} fill="var(--color-dividend-bank)" stroke="var(--color-surface)" strokeWidth={2} />
          <circle cx={cx} cy={s.y(stock[at])} r={5} fill="var(--color-dividend-stock)" stroke="var(--color-surface)" strokeWidth={2} />
        </svg>
      )}
      {hover != null && width > 0 && (
        <div aria-hidden="true" className="pointer-events-none absolute top-1 rounded-lg border border-line-strong bg-raised px-3 py-2 text-xs text-fg shadow-lg"
          style={{ width: TIP, left: Math.max(0, Math.min(width - TIP, cx > width / 2 ? cx - TIP - 12 : cx + 12)) }}>
          <p className="m-0 mb-1 text-fg-2">{fmtDate(days[at])}</p>
          {([[view.symbol, money.stock, "bg-dividend-stock"], ["Tiết kiệm", money.bank, "bg-dividend-bank"]] as const).map(([name, value, dot]) => (
            <p key={name} className="m-0 flex items-center gap-1.5"><i className={`size-2 rounded-full ${dot}`} />{name}<b className="ml-auto font-semibold">{value}</b></p>
          ))}
        </div>
      )}
    </div>
  );
}

/** Phần không đổi khi rê chuột: lưới, nhãn, hai đường */
const Lines = memo(function Lines({ view, capital, width, s }: { view: DividendCompare; capital: number; width: number; s: Scale }) {
  const id = useId(), { x, y, left } = s, { days, stock, bank } = view.series, last = days.length - 1;
  const path = useMemo(() => {
    const line = (a: number[]) => a.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");
    return { stock: line(stock), bank: line(bank) };
  }, [stock, bank, x, y]);
  const marks = width < 450 ? 2 : view.years === 1 ? 4 : Math.min(5, view.years);
  return (
    <>
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor="var(--color-dividend-stock)" stopOpacity={0.18} /><stop offset="1" stopColor="var(--color-dividend-stock)" stopOpacity={0.01} />
        </linearGradient>
      </defs>
      {s.marks.map(({ vnd, label }) => (
        <g key={vnd}>
          <line x1={left} x2={width} y1={y(vnd / capital)} y2={y(vnd / capital)} stroke="var(--color-line)" strokeDasharray="4 4" />
          <text x={left - 8} y={y(vnd / capital) + 4} textAnchor="end" className="fill-muted">{label}</text>
        </g>
      ))}
      {Array.from({ length: marks + 1 }, (_, k) => (
        <text key={k} x={x(Math.round((last * k) / marks))} y={WEALTH_HEIGHT - 8} textAnchor={k === 0 ? "start" : k === marks ? "end" : "middle"} className="fill-muted">
          {fmtMonthYear(days[Math.round((last * k) / marks)])}
        </text>
      ))}
      <path d={`${path.stock}V${BOTTOM}H${left}Z`} fill={`url(#${id})`} />
      <path d={path.bank} fill="none" stroke="var(--color-dividend-bank)" strokeWidth={2.2} strokeLinejoin="round" />
      <path d={path.stock} fill="none" stroke="var(--color-dividend-stock)" strokeWidth={2.2} strokeLinejoin="round" />
    </>
  );
});
