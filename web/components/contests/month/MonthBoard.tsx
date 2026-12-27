"use client";

// Bảng xếp hạng của trang Giải tháng ở phiên đang xem: 10 hạng đầu và dòng của mình. Bấm một người để đối đầu với mình, bấm mình
// để so với người liền hạng. Chỉ có hạng, biệt danh, số phiên có lệnh, ROI: không mã, lệnh, danh mục hay tổng tài sản.
import { motion } from "framer-motion";
import { ListOrdered, MousePointerClick } from "lucide-react";
import Link from "next/link";
import { memo, type CSSProperties } from "react";
import { cx } from "@/components/ui/Card";
import { fmtInt, fmtPct2 } from "@/lib/format";
import type { CrestTone, MonthRow } from "@/lib/contestMonth";
import { contestHref } from "@/lib/market";
import { monthHead, monthPanel, monthTitle, roiTone } from "../contestUi";
import { Crest } from "./Crest";

const TOP_ROWS = 10;
const COLS = "grid grid-cols-[56px_minmax(0,1fr)_36px_72px] max-[365px]:grid-cols-[34px_minmax(0,1fr)_36px_64px] items-center px-[11px] sm:grid-cols-[14%_minmax(0,1fr)_17%_11%_19%] sm:px-[19px]";
const PLACE = ["text-medal-gold-fg", "text-medal-silver", "text-medal-bronze"];

function Trend({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const lo = Math.min(...values), span = Math.max(...values) - lo || 1;
  return (
    <svg viewBox="0 0 70 27" className={cx("inline-block h-[27px] w-[70px] max-w-full", values[values.length - 1] < 0 ? "stroke-neg" : "stroke-pos")} aria-hidden="true">
      <polyline fill="none" strokeWidth={1.55} points={values.map((v, i) => `${((i * 69) / (values.length - 1)).toFixed(1)},${(24 - (21 * (v - lo)) / span).toFixed(1)}`).join(" ")} />
    </svg>
  );
}

export const MonthBoard = memo(function MonthBoard({ rows, caption, need, code, pair, color, playing, crest, pick }: {
  rows: MonthRow[]; caption: string; need: number; code: string; playing: boolean;
  /** Hai người đang đối đầu; null khi xem Cả nhóm */
  pair: [number, number] | null; color: (i: number) => string;
  crest: (row: MonthRow) => { emblem: number; tone: CrestTone }; pick: (row: MonthRow) => void;
}) {
  const top = rows.slice(0, TOP_ROWS);
  const mine = rows.find((x) => x.r.you);
  const shown = mine && !top.includes(mine) ? [...top, mine] : top;
  return (
    <section aria-labelledby="month-board-h" className={cx(monthPanel, "flex min-w-0 flex-col overflow-hidden")}>
      <div className={monthHead}>
        <h3 id="month-board-h" className={monthTitle}><ListOrdered className="size-[19px] text-muted" strokeWidth={1.8} aria-hidden="true" />Bảng xếp hạng</h3>
        <span className="text-right text-xs text-muted tabular-nums sm:text-[13px]">{caption}</span>
      </div>
      <div className={cx(COLS, "h-[34px] border-t border-line bg-sunken text-xs font-medium text-muted")} aria-hidden="true">
        <span>Hạng</span><span>Người chơi</span><span className="text-center max-sm:hidden">Xu hướng</span><span className="text-right">Phiên</span><span className="text-right">ROI ↓</span>
      </div>
      <ol className="m-0 list-none p-0">
        {shown.map((row) => {
          const { i, r, p, moved, trend } = row, short = p.active < need, lead = pair ? pair[0] === i : r.you, picked = pair?.[1] === i;
          return (
            <motion.li key={i} layout={playing ? "position" : false} transition={{ duration: 0.34, ease: [0.22, 0.7, 0.28, 1] }}>
              <button type="button" aria-pressed={pair != null && (lead || picked)} onClick={() => pick(row)}
                style={picked ? { "--tint": color(i) } as CSSProperties : undefined}
                className={cx(COLS, "h-11 w-full cursor-pointer border-t border-line text-left text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pos sm:h-[47px]",
                  lead ? "bg-pos-soft shadow-[inset_3px_0_0_var(--color-pos)]"
                    : picked ? "bg-[color-mix(in_srgb,var(--tint)_10%,var(--color-surface))] shadow-[inset_3px_0_0_var(--tint)]" : "bg-surface hover:bg-raised")}>
                <span className="flex items-center gap-1.5 tabular-nums">
                  <span className={cx("relative grid h-6 min-w-6 place-items-center px-1 font-semibold", lead && p.rank > 3 ? "text-pos" : PLACE[p.rank - 1],
                    p.rank <= 3 && "before:absolute before:inset-0 before:-skew-x-[7deg] before:rounded-[5px] before:border before:border-current before:bg-current/15 before:opacity-50")}>
                    <span className="relative"><span className="sr-only">Hạng </span>{fmtInt(p.rank)}</span>
                  </span>
                  {moved != null && moved !== 0 && (
                    <span className={cx("text-xs max-[365px]:hidden", moved > 0 ? "text-pos" : "text-neg")}>
                      <span aria-hidden="true">{moved > 0 ? "↑" : "↓"}{fmtInt(Math.abs(moved))}</span>
                      <span className="sr-only">{moved > 0 ? "tăng" : "giảm"} {fmtInt(Math.abs(moved))} bậc</span>
                    </span>
                  )}
                </span>
                <span className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
                  <Crest {...crest(row)} className="size-6 sm:size-[31px]" />
                  <span className={cx("truncate", lead && "text-pos")}>{r.nickname}</span>
                  {r.you && <span className="flex-none text-[11px] font-semibold text-pos">Bạn</span>}
                </span>
                <span className="text-center max-sm:hidden"><Trend values={trend} /></span>
                <span className={cx("text-right tabular-nums", short && "text-medal-gold-fg")}>
                  {fmtInt(p.active)}<span className="sr-only"> phiên có lệnh{short ? ", chưa đủ để xét giải" : ""}</span>
                </span>
                <span className={cx("text-right font-semibold tabular-nums", roiTone(p.roi_pct))}>{fmtPct2(p.roi_pct)}</span>
              </button>
            </motion.li>
          );
        })}
      </ol>
      <div className="mt-auto flex items-center gap-2.5 border-t border-line px-3 py-1 text-xs text-muted sm:px-5">
        <MousePointerClick className="size-[15px] flex-none" strokeWidth={1.8} aria-hidden="true" />
        <span className="flex-1 py-1.5">{mine ? "Chọn một người để đối đầu với bạn. Chọn dòng của bạn để so với người liền hạng." : "Chọn một người để đối đầu với người dẫn đầu."}</span>
        <Link href={contestHref(code)} className="inline-flex h-10 flex-none items-center font-medium text-pos hover:text-pos-hover">Bảng đầy đủ</Link>
      </div>
    </section>
  );
});
