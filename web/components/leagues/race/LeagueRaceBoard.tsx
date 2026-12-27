"use client";

// Bảng xếp hạng nhóm ở phiên đang xem: mọi thành viên, dòng trượt khi đổi hạng. Thể thức Kỷ luật có thanh cơ cấu điểm. Bấm một
// người để đối đầu, "So sánh điểm" mở bảng từng phần của hai người. Không có mã, lệnh, danh mục hay tổng tài sản.
import { motion } from "framer-motion";
import { ChevronRight, ListOrdered } from "lucide-react";
import { memo, useState } from "react";
import { monthHead, monthPanel, monthTitle, roiTone } from "@/components/contests/contestUi";
import { Crest } from "@/components/contests/month/Crest";
import { AvatarFrame, HonorTag } from "@/components/games/arcade/AvatarFrame";
import { Modal } from "@/components/paper/portfolio/parts";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtDec1, fmtDec2, fmtInt, fmtPct2 } from "@/lib/format";
import type { CrestFor, LeagueRow } from "@/lib/leagueRace";
import type { LeaguePart, LeagueRace } from "@/lib/types";
import { PARTS, badgeText } from "./parts";

const GAP = "items-center gap-x-2 px-[11px] sm:px-5 lg:max-xl:px-[13px]";
const COLS = {
  score: cx("grid grid-cols-[34px_minmax(0,1fr)_52px_70px] max-[365px]:grid-cols-[30px_minmax(0,1fr)_42px_60px] sm:grid-cols-[8%_minmax(0,1.1fr)_minmax(0,1fr)_11%_13%_12%]", GAP),
  roi: cx("grid grid-cols-[34px_minmax(0,1fr)_44px_74px] max-[365px]:grid-cols-[30px_minmax(0,1fr)_40px_60px] sm:grid-cols-[8%_minmax(0,1fr)_16%_18%_16%]", GAP),
};
const PLACE = ["text-medal-gold-fg", "text-medal-silver", "text-medal-bronze"];
/** Từ số người này bảng cuộn trong khung; dòng của mình bám mép khung nên luôn thấy */
const SCROLL_FROM = 13;
const more = "inline-flex min-h-10 cursor-pointer items-center gap-1.5 text-[13px] font-medium text-pos hover:text-pos-hover focus-visible:outline-2 focus-visible:outline-pos";
const down = (x: number) => `${fmtDec2(x)}%`;

/** Thanh cơ cấu điểm trên thang 100: phần trống bên phải là điểm chưa đạt */
function PartsBar({ parts }: { parts: Record<LeaguePart, number> }) {
  return (
    <span role="img" aria-label={PARTS.map((p) => `${p.name} ${fmtDec2(parts[p.key])}`).join(", ")} className="flex h-[7px] w-full gap-[3px] max-sm:hidden">
      {PARTS.map((p) => <span key={p.key} className={cx("h-full rounded-[2px] transition-[width] duration-300", p.bg)} style={{ width: `${parts[p.key]}%` }} />)}
    </span>
  );
}

/** So sánh hai người ở phiên đang xem: từng phần điểm (thể thức Kỷ luật), ROI, sụt giảm */
function Compare({ race, a, b, day, onClose }: { race: LeagueRace; a?: LeagueRow; b?: LeagueRow; day: string; onClose: () => void }) {
  const score = race.format === "score";
  const lines: [string, string, string][] = !a || !b ? [] : score
    ? [...PARTS.map((p): [string, string, string] => [`${p.name} / ${fmtInt(p.max)}`, fmtDec2(a.p.parts?.[p.key]), fmtDec2(b.p.parts?.[p.key])]), ["Tổng điểm", fmtDec2(a.p.score), fmtDec2(b.p.score)]]
    : [["ROI", fmtPct2(a.p.roi_pct), fmtPct2(b.p.roi_pct)], ["Sụt giảm lớn nhất", down(a.p.max_drawdown_pct), down(b.p.max_drawdown_pct)], ["Phiên có lệnh", fmtInt(a.p.active), fmtInt(b.p.active)]];
  return (
    <Modal title={score ? "So sánh điểm" : "So sánh hai người"} onClose={onClose}>
      {!a || !b ? <p className="m-0 text-muted">Chưa đủ hai người có hạng ở phiên {day}.</p> : (
        <table className="w-full table-fixed border-collapse text-sm tabular-nums">
          <caption className="pb-2 text-left text-[13px] text-muted">Phiên {day}</caption>
          <thead><tr className="text-right"><th className="w-[38%]"><span className="sr-only">Mục</span></th><th className="truncate py-2 font-semibold text-pos">{a.r.nickname}</th><th className="truncate py-2 pl-3 font-semibold text-medal-gold-fg">{b.r.nickname}</th></tr></thead>
          <tbody>
            {lines.map(([name, x, y], k) => (
              <tr key={name} className={cx("border-t border-line text-right", k === lines.length - 1 && score && "font-semibold")}>
                <th scope="row" className="py-2.5 text-left font-normal text-muted">{name}</th><td className="py-2.5">{x}</td><td className="py-2.5">{y}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Modal>
  );
}

export const LeagueRaceBoard = memo(function LeagueRaceBoard({ race, session, rows, pair, ended, playing, crest, pick, onDuel }: {
  race: LeagueRace; session: number; rows: LeagueRow[];
  /** Hai người đang đối đầu; null khi xem Cả nhóm */
  pair: [number, number] | null; ended: boolean; playing: boolean; crest: CrestFor; pick: (x: { i: number }) => void;
  /** Sang chế độ Đối đầu; không có khi mới một người có hạng */
  onDuel?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const score = race.format === "score", cols = COLS[race.format];
  const day = fmtDate(race.sessions[race.frames.reduce((best, f) => (f.s <= session ? Math.max(best, f.s) : best), 1) - 1]);
  const long = rows.length >= SCROLL_FROM;
  return (
    <section aria-labelledby="league-board-h" className={cx(monthPanel, "min-w-0 overflow-hidden")}>
      <div className={monthHead}>
        <h2 id="league-board-h" className={monthTitle}><ListOrdered className="size-[17px] text-muted sm:size-[19px]" strokeWidth={1.8} aria-hidden="true" />{ended && session === race.last ? "Bảng chung cuộc" : "Bảng xếp hạng"}</h2>
        <span className="text-xs text-muted tabular-nums sm:text-[13px]">{day}</span>
      </div>
      <motion.div layoutScroll tabIndex={long ? 0 : undefined} role={long ? "group" : undefined} aria-label={long ? "Danh sách cuộn được" : undefined} className={cx(long && "relative max-h-[640px] scroll-py-24 overflow-y-auto overscroll-contain")}>
        <div className={cx(cols, "h-[34px] border-t border-line bg-surface text-xs text-muted", long && "sticky top-0 z-20")} aria-hidden="true">
          <span>Hạng</span><span>Thành viên</span>
          {score ? <><span className="max-sm:hidden">Cơ cấu điểm</span><span className="text-right">Điểm ↓</span><span className="text-right">ROI</span></>
            : <><span className="text-right">Phiên</span><span className="text-right">ROI ↓</span></>}
          <span className="text-right max-sm:hidden">Sụt giảm</span>
        </div>
        <ol className="m-0 list-none p-0" aria-label="Thứ hạng thành viên">
          {rows.map((x) => {
            const { i, r, p } = x, lead = pair ? pair[0] === i : r.you, picked = pair?.[1] === i;
            const stick = long && r.you;
            return (
              <motion.li key={i} layout={playing && !stick ? "position" : false} transition={{ duration: 0.34, ease: [0.22, 0.7, 0.28, 1] }} className={cx("bg-surface", stick && "sticky top-[34px] bottom-0 z-10")}>
                <button type="button" disabled={!onDuel} aria-pressed={pair ? lead || picked : undefined} onClick={() => pick(x)}
                  className={cx(cols, "h-[46px] w-full cursor-pointer border-t border-line text-left text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pos disabled:cursor-default sm:h-[54px] sm:text-sm",
                    lead ? "bg-pos/8 shadow-[inset_3px_0_0_var(--color-pos)]" : picked ? "bg-medal-gold/5 shadow-[inset_3px_0_0_var(--color-medal-gold)]" : "enabled:hover:bg-raised")}>
                  <span className={cx("font-semibold tabular-nums", PLACE[p.rank - 1])}><span className="sr-only">Hạng </span>{fmtInt(p.rank)}</span>
                  <span className="flex min-w-0 items-center gap-2">
                    <AvatarFrame frame={r.frame} className="max-[365px]:hidden"><Crest {...crest(r.nickname, r.you)} className="size-6 sm:size-[31px]" /></AvatarFrame>
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="flex min-w-0 items-center gap-2"><span className={cx("truncate", lead && "text-pos")}>{r.nickname}</span>{r.you && <span className="flex-none text-xs text-pos">Bạn</span>}</span>
                      {(r.honor || p.badges.length > 0) && (
                        <span className="mt-0.5 flex min-w-0 items-center gap-1.5 max-sm:hidden">
                          {r.honor ? <HonorTag honor={r.honor} /> : <span className="truncate text-xs font-normal text-medal-gold-fg" title={badgeText(p.badges)}>{badgeText(p.badges)}</span>}
                        </span>
                      )}
                    </span>
                  </span>
                  {score ? <>{p.parts ? <PartsBar parts={p.parts} /> : <span className="max-sm:hidden" />}<span className="text-right font-semibold tabular-nums"><span className="sr-only">Điểm </span>{fmtDec1(p.score)}</span></>
                    : <span className="text-right tabular-nums">{fmtInt(p.active)}<span className="sr-only"> phiên có lệnh</span></span>}
                  <span className={cx("text-right tabular-nums", roiTone(p.roi_pct))}><span className="sr-only">ROI </span>{fmtPct2(p.roi_pct)}</span>
                  <span className="text-right tabular-nums max-sm:hidden"><span className="sr-only">Sụt giảm </span>{down(p.max_drawdown_pct)}</span>
                </button>
              </motion.li>
            );
          })}
        </ol>
      </motion.div>
      {(score || onDuel) && (
        <div className="flex min-h-[50px] items-center gap-4 border-t border-line px-3 py-1 text-xs text-muted max-sm:justify-center sm:px-5">
          {score && PARTS.map((p) => <span key={p.key} className="inline-flex items-center gap-1.5 max-sm:hidden"><span className={cx("size-2 rounded-[2px]", p.bg)} aria-hidden="true" />{p.name}</span>)}
          {onDuel && (
            <button type="button" aria-haspopup={pair ? "dialog" : undefined} onClick={() => (pair ? setOpen(true) : onDuel())} className={cx(more, "sm:ml-auto")}>
              {pair ? (score ? "So sánh điểm" : "So sánh hai người") : "Chọn cặp đối đầu"}<ChevronRight className="size-[15px]" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
      {open && pair && <Compare race={race} a={rows.find((x) => x.i === pair[0])} b={rows.find((x) => x.i === pair[1])} day={day} onClose={() => setOpen(false)} />}
    </section>
  );
});
