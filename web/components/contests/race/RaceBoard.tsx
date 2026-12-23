"use client";

// Bảng xếp hạng rút gọn ở phiên đang xem trên Đường đua: 10 hạng đầu và dòng của mình; dòng trượt khi đổi hạng. Bấm một
// người để so găng. Không có mã, lệnh, danh mục hay tổng tài sản.
import { motion } from "framer-motion";
import Link from "next/link";
import { memo } from "react";
import { cx } from "@/components/ui/Card";
import { fmtInt, fmtPct2 } from "@/lib/format";
import { contestHref } from "@/lib/market";
import { latestAt } from "@/lib/race";
import type { ContestRace } from "@/lib/types";
import { arenaPanel } from "../arena";
import { AvatarBadge } from "../AvatarBadge";
import { ghostLink, roiTone } from "../contestUi";
import { JERSEY, type JerseyKind } from "./RaceJerseys";
import { AsOf, Moved } from "./RaceMe";

const TOP_ROWS = 10;
const COLS = "grid grid-cols-[28px_36px_minmax(0,1fr)_84px] items-center gap-2 px-1.5 sm:grid-cols-[34px_44px_minmax(0,1fr)_104px_96px_88px] sm:gap-2.5 sm:px-3";
export const RANK_TONE = ["text-medal-gold-fg", "text-medal-silver", "text-medal-bronze"];

export function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return <span className="max-sm:hidden" />;
  const lo = Math.min(...values), span = Math.max(...values) - lo || 1;
  const pts = values.map((v, i) => `${(3 + (i * 90) / (values.length - 1)).toFixed(1)},${(23 - ((v - lo) / span) * 20).toFixed(1)}`).join(" ");
  return (
    <svg viewBox="0 0 96 26" className="h-[26px] w-full max-sm:hidden" aria-hidden="true">
      <polyline points={pts} fill="none" strokeWidth={1.8} strokeLinejoin="round" className={values[values.length - 1] >= values[0] ? "stroke-pos" : "stroke-neg"} />
    </svg>
  );
}

interface BoardProps { race: ContestRace; session: number; rival: number | null; pick: (runner: number | null) => void; code: string }

export const RaceBoard = memo(function RaceBoard({ race, session, rival, pick, code }: BoardProps) {
  const frame = latestAt(race.frames, session);
  if (!frame) return null;
  const rows = race.runners.flatMap((r, i) => {
    const at = r.points.findIndex((p) => p.s === frame.s);
    if (at < 0) return [];
    const p = r.points[at];
    return [{ i, r, p, moved: at > 0 ? r.points[at - 1].rank - p.rank : null, recent: r.points.slice(Math.max(0, at - 5), at + 1).map((q) => q.roi_pct) }];
  }).sort((a, b) => a.p.rank - b.p.rank);
  // Mình ngoài 10 hạng đầu thì chiếm dòng cuối, nên bảng luôn cùng chiều cao khi tua
  const top = rows.slice(0, TOP_ROWS);
  const mine = rows.find((x) => x.r.you);
  const shown = mine && !top.includes(mine) ? [...top, mine] : rows.slice(0, TOP_ROWS + 1);
  const worn = (i: number) => (Object.keys(JERSEY) as JerseyKind[]).filter((k) => frame.jerseys[k]?.runner === i);
  return (
    <section aria-labelledby="race-board-h" className={arenaPanel}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="race-board-h" className="m-0 text-[17px] font-semibold">Bảng xếp hạng</h2>
        <AsOf race={race} session={session} />
        <span className="text-[13px] text-muted">Bấm một người để so găng</span>
      </div>
      <div>
        <div className={cx(COLS, "h-8 text-[13px] text-muted")} aria-hidden="true">
          <span className="text-center">Hạng</span><span /><span>Nhà đầu tư</span>
          <span className="max-sm:hidden">5 phiên gần nhất</span><span className="text-right max-sm:hidden">Phiên có lệnh</span><span className="text-right">ROI</span>
        </div>
        <ol className="m-0 flex list-none flex-col gap-0.5 p-0">
          {shown.map(({ i, r, p, moved, recent }) => {
            const short = p.active < race.min_active_sessions;
            return (
              <motion.li key={i} layout="position" transition={{ duration: 0.35, ease: [0.3, 0.8, 0.3, 1] }}>
                <button type="button" disabled={r.you} aria-pressed={r.you ? undefined : rival === i} onClick={() => pick(i)}
                  className={cx(COLS, "h-[46px] w-full rounded-lg text-left transition-colors focus-visible:outline-2 focus-visible:outline-pos",
                    r.you ? "bg-pos-soft" : rival === i ? "bg-jersey-climb/10 shadow-[inset_0_0_0_1.5px_var(--color-jersey-climb)]" : "hover:bg-game-elev-2")}>
                  <span className={cx("text-center font-mono font-semibold tabular-nums", RANK_TONE[p.rank - 1])}><span className="sr-only">Hạng </span>{fmtInt(p.rank)}</span>
                  <Moved places={moved} />
                  <span className="flex min-w-0 items-center gap-2.5">
                    <AvatarBadge avatar={r.avatar} seed={r.nickname} size={30} />
                    <span className="min-w-0 leading-tight">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-[15px] font-semibold">{r.you ? "Bạn" : r.nickname}</span>
                        {worn(i).map((k) => <span key={k} title={JERSEY[k].name} role="img" aria-label={JERSEY[k].name} className={cx("size-2.5 flex-none rounded-[3px]", JERSEY[k].bg)} />)}
                      </span>
                      {short && <span className="block truncate text-xs text-event tabular-nums sm:hidden">{fmtInt(p.active)}/{fmtInt(race.min_active_sessions)}<span className="sr-only"> phiên có lệnh, chưa đủ điều kiện nhận giải</span><span aria-hidden="true"> phiên</span></span>}
                    </span>
                  </span>
                  <Spark values={recent} />
                  <span className={cx("text-right font-mono text-sm tabular-nums max-sm:hidden", short ? "text-event" : "text-muted")}
                    title={short ? "Chưa đủ điều kiện nhận giải" : undefined}>{short ? `${fmtInt(p.active)}/${fmtInt(race.min_active_sessions)}` : fmtInt(p.active)}<span className="sr-only"> phiên có lệnh</span></span>
                  <span className={cx("text-right font-mono font-semibold tabular-nums", roiTone(p.roi_pct))}>{fmtPct2(p.roi_pct)}</span>
                </button>
              </motion.li>
            );
          })}
        </ol>
      </div>
      <Link href={contestHref(code)} className={cx(ghostLink, "self-start")}>Bảng đầy đủ và giải thưởng</Link>
    </section>
  );
});
