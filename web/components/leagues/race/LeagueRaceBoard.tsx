"use client";

// Bảng xếp hạng nhóm ở phiên đang xem trên Đường đua: mọi thành viên, dòng trượt khi đổi hạng. Thể thức Kỷ luật có thanh
// chia điểm thành ba phần. Bấm một người để so găng. Không có mã, lệnh, danh mục hay tổng tài sản.
import { motion } from "framer-motion";
import { BadgeCheck } from "lucide-react";
import { memo } from "react";
import { AvatarBadge } from "@/components/contests/AvatarBadge";
import { arenaPanel } from "@/components/contests/arena";
import { roiTone } from "@/components/contests/contestUi";
import { RANK_TONE, Spark } from "@/components/contests/race/RaceBoard";
import { Moved } from "@/components/contests/race/RaceMe";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { fmtDec2, fmtInt, fmtPct2 } from "@/lib/format";
import { latestAt } from "@/lib/race";
import type { LeaguePart, LeagueRace } from "@/lib/types";
import { PARTS, badgeText } from "./parts";

const COLS = "grid grid-cols-[24px_30px_minmax(0,1fr)_56px_72px] items-center gap-x-2 px-1.5 sm:grid-cols-[34px_40px_minmax(0,1.15fr)_minmax(0,1fr)_62px_80px_78px] sm:gap-x-2.5 sm:px-3";
/** Từ số người này bảng cuộn trong khung; dòng của mình bám mép khung nên luôn thấy */
const SCROLL_FROM = 13;

/** Thanh chia điểm trên thang 100: phần trống bên phải là điểm chưa đạt */
function PartsBar({ parts }: { parts: Record<LeaguePart, number> }) {
  return (
    <span role="img" aria-label={PARTS.map((p) => `${p.name} ${fmtDec2(parts[p.key])}`).join(", ")}
      className="flex h-2 gap-0.5 overflow-hidden rounded bg-line max-sm:col-span-3 max-sm:col-start-3 max-sm:row-start-2 sm:h-3">
      {PARTS.map((p) => <span key={p.key} className={cx("h-full transition-[width] duration-300", p.bg)} style={{ width: `${parts[p.key]}%` }} />)}
    </span>
  );
}

interface BoardProps { race: LeagueRace; session: number; rival: number | null; pick: (runner: number | null) => void; ended: boolean }

export const LeagueRaceBoard = memo(function LeagueRaceBoard({ race, session, rival, pick, ended }: BoardProps) {
  const frame = latestAt(race.frames, session);
  if (!frame) return null;
  const score = race.format === "score";
  const rows = race.runners.flatMap((r, i) => {
    const at = r.points.findIndex((p) => p.s === frame.s);
    return at < 0 ? [] : [{ i, r, p: r.points[at], recent: score ? [] : r.points.slice(Math.max(0, at - 5), at + 1).map((q) => q.roi_pct) }];
  }).sort((a, b) => a.p.rank - b.p.rank);
  const long = rows.length >= SCROLL_FROM;
  const index = latestAt(race.index, session)?.roi_pct;
  return (
    <section aria-labelledby="league-board-h" className={arenaPanel}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h2 id="league-board-h" className="m-0 text-[17px] font-semibold">{ended && frame.s === race.last ? "Bảng chung cuộc" : "Bảng xếp hạng nhóm"}</h2>
          <HelpTip term="Bảng xếp hạng">
            {score
              ? "Paper2Pro Score thang 100: Hiệu suất 50 điểm (ROI so với VN-Index cùng kỳ), Rủi ro 30 điểm (sụt giảm lớn nhất càng nhỏ càng cao), Kỷ luật 20 điểm (bán trong 2 phiên sau khi quy tắc bán tự đặt đạt; chưa có lần nào thì 10 điểm). Cập nhật sau mỗi phiên."
              : "Xếp theo ROI, bằng ROI thì sụt giảm thấp hơn đứng trên. Cập nhật sau mỗi phiên."}
          </HelpTip>
        </div>
        {race.runners.length > 1 && <span className="text-[13px] text-muted">Bấm một người để so găng</span>}
      </div>
      <div>
        <div className={cx(COLS, "h-8 text-[13px] text-muted")} aria-hidden="true">
          <span className="text-center max-sm:col-span-2 max-sm:text-left">Hạng</span><span className="max-sm:hidden" /><span>Thành viên</span>
          <span className="max-sm:hidden">{score ? "Điểm đến từ đâu" : "5 phiên gần nhất"}</span>
          <span className="text-right">{score ? "Điểm" : "Phiên"}</span><span className="text-right">ROI</span><span className="text-right max-sm:hidden">Sụt giảm</span>
        </div>
        <motion.ol layoutScroll tabIndex={long ? 0 : undefined} aria-label="Thứ hạng thành viên"
          className={cx("m-0 flex list-none flex-col gap-0.5 p-0", long && "relative max-h-[696px] scroll-py-16 overflow-y-auto overscroll-contain")}>
          {rows.map(({ i, r, p, recent }) => (
            <motion.li key={r.nickname} layout={long && r.you ? false : "position"} transition={{ duration: 0.35, ease: [0.3, 0.8, 0.3, 1] }}
              className={cx("flex-none", long && r.you && "sticky top-0 bottom-0 z-10 rounded-lg bg-game-elev-1")}>
              <button type="button" disabled={r.you} aria-pressed={r.you ? undefined : rival === i} onClick={() => pick(i)}
                className={cx(COLS, "h-14 w-full content-center gap-y-1.5 rounded-lg text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pos",
                  r.you ? "bg-pos-soft" : rival === i ? "bg-jersey-climb/10 shadow-[inset_0_0_0_1.5px_var(--color-jersey-climb)]" : "hover:bg-game-elev-2")}>
                <span className={cx("text-center font-mono font-semibold tabular-nums", score && "max-sm:row-span-2", RANK_TONE[p.rank - 1])}><span className="sr-only">Hạng </span>{fmtInt(p.rank)}</span>
                <span className={cx(score && "max-sm:row-span-2")}><Moved places={p.moved} /></span>
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className={cx("grid flex-none place-items-center rounded-full max-sm:hidden", r.frame && "bg-linear-to-br from-medal-gold via-event to-medal-gold p-[2px]")} title={r.frame ? 'Khung "Bò Tót Phố Wall"' : undefined}>
                    <AvatarBadge avatar={r.avatar} seed={r.nickname} size={32} />
                  </span>
                  <span className="min-w-0 leading-tight">
                    <span className="flex items-center gap-1">
                      <span className="truncate text-[15px] font-semibold">{r.you ? "Bạn" : r.nickname}</span>
                      {r.founder && <BadgeCheck className="size-4 flex-none text-medal-gold" role="img" aria-label="Nhà Tạo Lập" />}
                    </span>
                    {p.badges.length > 0 && <span className="block truncate text-xs text-medal-gold-fg max-sm:hidden" title={badgeText(p.badges)}>{badgeText(p.badges)}</span>}
                  </span>
                </span>
                {score ? p.parts && <PartsBar parts={p.parts} /> : <Spark values={recent} />}
                <span className="text-right font-mono text-[15px] font-semibold tabular-nums">{score && <span className="sr-only">Điểm </span>}{score ? fmtDec2(p.score) : fmtInt(p.active)}{!score && <span className="sr-only"> phiên có lệnh</span>}</span>
                <span className={cx("text-right font-mono font-semibold tabular-nums max-sm:text-[15px]", roiTone(p.roi_pct))}><span className="sr-only">ROI </span>{fmtPct2(p.roi_pct)}</span>
                <span className="text-right font-mono text-sm text-muted tabular-nums max-sm:hidden"><span className="sr-only">Sụt giảm </span>{fmtPct2(p.max_drawdown_pct === 0 ? 0 : -p.max_drawdown_pct)}</span>
              </button>
            </motion.li>
          ))}
        </motion.ol>
      </div>
      <p className="m-0 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
        {score && PARTS.map((p) => (
          <span key={p.key} className="inline-flex items-center gap-1.5 tabular-nums"><span className={cx("size-2.5 rounded-[3px]", p.bg)} aria-hidden="true" />{p.name}, tối đa {fmtInt(p.max)}</span>
        ))}
        {!score && <span>Phiên: số phiên có lệnh khớp</span>}
        {index != null && <span>VN-Index cùng kỳ <span className={cx("font-mono tabular-nums", roiTone(index))}>{fmtPct2(index)}</span></span>}
      </p>
    </section>
  );
});
