"use client";

// Lưới biểu đồ: mỗi mã khớp một ô nến 70 phiên, để lướt nhanh hình dạng giá. Bấm ô mở khung xem nhanh.
import { memo, useMemo } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtDateShort, fmtPct, fmtPrice } from "@/lib/format";
import type { ScanCandles, ScanRow } from "@/lib/types";
import { CandlePaths, candleShape } from "./Candles";
import { FreshTag, sessionTone } from "./ResultsTable";
import { STAGE_DOT } from "./stageDot";

const W = 226, H = 92, BARS = 70;

const Mini = memo(function Mini({ c }: { c: ScanCandles }) {
  const shape = useMemo(() => candleShape(c, BARS, W, H, 3), [c]);
  return <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" className="block h-[92px] w-full"><CandlePaths shape={shape} /></svg>;
});

export function CandleGrid({ rows, asOf, candles, failed, onRetry, fresh, selected, onOpen, className }: {
  rows: ScanRow[];
  asOf: string;
  candles: (symbol: string) => ScanCandles | null;
  failed: boolean;
  onRetry: () => void;
  fresh: ReadonlySet<string>;
  selected: string | null;
  onOpen: (symbol: string, keyboard: boolean) => void;
  className?: string;
}) {
  return (
    <div data-results className={cx("overflow-y-auto overscroll-contain scroll-thin", className)}>
      {failed && (
        <div role="alert" className="flex items-center gap-3 border-b border-line px-4 py-2 text-[13px] text-muted">Không tải được biểu đồ của một số mã.<Button variant="ghost" onClick={onRetry} className="h-9! text-[13px]">Thử lại</Button></div>
      )}
      {/* Viền ô là bóng 1px lệch phải và xuống: đủ nét ở mọi số cột, không cần biết ô nào cuối hàng */}
      <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(210px,1fr))] p-0 max-sm:grid-cols-2">
        {rows.map((r) => {
          const c = candles(r.symbol);
          return (
            <li key={r.symbol} data-symbol={r.symbol} className="relative min-w-0 shadow-[1px_1px_0_0_var(--color-line)]">
              <button type="button" onClick={(e) => onOpen(r.symbol, e.detail === 0)} aria-expanded={selected === r.symbol} aria-controls="quick-view"
                className={cx("flex w-full cursor-pointer flex-col gap-2 px-3 py-2.5 text-left text-[13px] tabular-nums focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-attn", selected === r.symbol ? "bg-attn-row" : "hover:bg-raised")}>
                <span className="flex h-5 w-full items-center gap-1.5 whitespace-nowrap max-[400px]:gap-1">
                  <b className="text-sm font-semibold">{r.symbol}</b>
                  {fresh.has(r.symbol) && <FreshTag />}
                  {r.as_of < asOf && <span className="text-2xs text-event max-sm:hidden">đến {fmtDateShort(r.as_of)}</span>}
                  <span className="ml-auto">{fmtPrice(r.close)}</span>
                  <span className={sessionTone(r)}>{fmtPct(r.day_pct)}</span>
                </span>
                {c?.t.length ? <Mini c={c} /> : c || failed ? <span className="flex h-[92px] w-full items-center justify-center text-xs text-faint">{c ? "Chưa có nến" : "—"}</span> : <Skeleton className="h-[92px] w-full" />}
                <span className="flex w-full min-w-0 items-center gap-[7px] text-xs text-muted">
                  <span aria-hidden="true" className={cx("size-[7px] flex-none rounded-full", STAGE_DOT[r.stage_group] ?? STAGE_DOT.unclear)} /><span className="truncate">{r.stage}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
