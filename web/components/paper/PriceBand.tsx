"use client";

// Dải giá của phiên ở phiếu Đặt lệnh: Sàn, Thấp, Tham chiếu, Cao, Trần (bấm một giá thì điền vào ô Giá) và thanh kéo đi theo từng
// bước giá hợp lệ. Thấp, Cao của phiên lấy từ bước giá đang hiện (DepthCtx) nên chỉ hai ô đó vẽ lại khi giá đổi.
import { memo, useMemo, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtBoardPrice } from "@/lib/format";
import type { PaperQuote } from "@/lib/types";
import { priceGrid } from "./estimate";
import { Term } from "./glossary";
import { useDepth } from "./PaperDepth";

type Pick = (priceK: number) => void;

function Cell({ name, short, value, tone, align, disabled, onPick, help }: {
  name: string; short: string; value: number | null | undefined; tone: string; align: string; disabled: boolean; onPick: Pick; help?: React.ReactNode;
}) {
  return (
    <div className={cx("flex min-w-0 flex-col", align)}>
      <dt className="flex items-center gap-0.5 text-xs leading-[18px] text-muted">
        {name === short ? name : <><span aria-hidden="true">{short}</span><span className="sr-only">{name}</span></>}{help}
      </dt>
      <dd className="m-0">
        <button type="button" disabled={value == null || disabled} onClick={() => { if (value != null) onPick(value); }}
          aria-label={`Điền giá ${name.toLowerCase()} ${fmtBoardPrice(value)}`}
          className={cx("relative -mx-1 cursor-pointer rounded px-1 font-mono text-[13px] leading-5 font-semibold tabular-nums transition-colors before:absolute before:-inset-x-0.5 before:-inset-y-1 before:content-[''] hover:bg-raised disabled:cursor-default disabled:hover:bg-transparent",
            value == null ? "text-faint" : tone)}>
          {fmtBoardPrice(value)}
        </button>
      </dd>
    </div>
  );
}

/** Thấp / Cao của phiên. Chỉ hiện khi bước giá cùng mã và cùng giá tham chiếu với phiên đặt lệnh: ngoài giờ, bước giá còn là
 *  của phiên trước nên biên độ khác, để trống (vẫn giữ chỗ). Đổi mã: báo giá và bước giá về lệch nhau, giữ số đã hiện (mờ) tới khi
 *  bước giá của mã mới về (Zero-Reset on Symbol Change). */
function SessionCell({ which, quote, disabled, onPick }: { which: "low" | "high"; quote: PaperQuote | null; disabled: boolean; onPick: Pick }) {
  const { d, sym, error } = useDepth();
  const waiting = quote == null || (sym != null && sym !== quote.symbol && !error);
  const ok = !waiting && sym === quote.symbol && d?.ref != null && Math.abs(d.ref - quote.ref) < 1e-9;
  const now = ok ? d?.trade?.[which] ?? null : null;
  const nowTone = now == null || !quote ? "text-faint" : now === quote.ref ? "text-ref" : now > quote.ref ? "text-pos" : "text-neg";
  const [kept, setKept] = useState<{ v: number | null; tone: string }>({ v: null, tone: "text-faint" });
  if (!waiting && (kept.v !== now || kept.tone !== nowTone)) setKept({ v: now, tone: nowTone });
  const { v, tone } = waiting ? kept : { v: now, tone: nowTone };
  return <Cell name={which === "low" ? "Thấp" : "Cao"} short={which === "low" ? "Thấp" : "Cao"} value={v} tone={cx(tone, waiting && "opacity-60")} align="items-center" disabled={disabled || waiting} onPick={onPick} />;
}

export const PriceBand = memo(function PriceBand({ quote, stale, price, fallback, locked, onPick }: {
  /** Báo giá đang hiện; đổi mã thì còn là của mã cũ (`stale`: mờ, không bấm được) */
  quote: PaperQuote | null;
  stale: boolean;
  /** Giá đang đặt, nghìn đồng; null khi chưa nhập */
  price: number | null;
  /** Chưa nhập giá thì tay kéo đứng mờ ở mức này */
  fallback: number | null;
  /** Lệnh MTL, ATO, ATC: không đặt giá */
  locked: boolean;
  onPick: Pick;
}) {
  const grid = useMemo(() => (quote && quote.tick_bands.length > 0 ? priceGrid(quote.tick_bands, quote.floor, quote.ceiling) : []), [quote]);
  const at = price ?? fallback;
  let index = 0;
  if (at != null) for (let i = 1; i < grid.length; i++) if (Math.abs(grid[i] - at) < Math.abs(grid[index] - at)) index = i;
  const refAt = quote && quote.ceiling > quote.floor ? ((quote.ref - quote.floor) / (quote.ceiling - quote.floor)) * 100 : 50;
  const off = stale || quote == null;
  return (
    <div className={cx("flex flex-col gap-0.5 transition-opacity duration-150", stale && "opacity-60")}>
      <dl aria-busy={stale} className="m-0 grid grid-cols-5">
        <Cell name="Sàn" short="Sàn" value={quote?.floor} tone="text-floor" align="items-start" disabled={off} onPick={onPick} help={<Term k="floor" float />} />
        <SessionCell which="low" quote={quote} disabled={off} onPick={onPick} />
        <Cell name="Tham chiếu" short="TC" value={quote?.ref} tone="text-ref" align="items-center" disabled={off} onPick={onPick} help={<Term k="ref" float />} />
        <SessionCell which="high" quote={quote} disabled={off} onPick={onPick} />
        <Cell name="Trần" short="Trần" value={quote?.ceiling} tone="text-ceiling" align="items-end" disabled={off} onPick={onPick} help={<Term k="ceiling" float />} />
      </dl>
      <input type="range" className="price-range" min={0} max={Math.max(1, grid.length - 1)} step={1} value={index} data-empty={price == null || locked}
        disabled={off || locked || grid.length < 2} onChange={(e) => onPick(grid[Number(e.target.value)])}
        aria-label="Kéo chọn giá từ sàn tới trần" aria-valuetext={price == null ? "Chưa nhập giá" : fmtBoardPrice(price)}
        style={{ "--ref-at": `${refAt}%` } as React.CSSProperties} />
    </div>
  );
});
