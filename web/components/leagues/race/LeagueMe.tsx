"use client";

// Vị trí của mình ở phiên đang xem trên Đường đua giải nhóm: hạng, điểm tách ba phần (thể thức Kỷ luật), ROI, khoảng cách
// với người đứng trên và phần điểm đang kém nhất. Số do server tính cho từng phiên (wyckoff/league_race.py).
import { memo } from "react";
import { AvatarBadge } from "@/components/contests/AvatarBadge";
import { roiTone } from "@/components/contests/contestUi";
import { Moved, RaceCell, RaceUnit } from "@/components/contests/race/RaceMe";
import { cx } from "@/components/ui/Card";
import { fmtDec2, fmtInt, fmtPct2, fmtSignedDec2 } from "@/lib/format";
import { latestAt } from "@/lib/race";
import type { LeaguePart, LeagueRace } from "@/lib/types";
import { PARTS, partName } from "./parts";

function Score({ score, parts }: { score: number; parts: Record<LeaguePart, number> }) {
  return (
    <div className="col-span-2 min-w-0 border-t border-line px-4 py-3 sm:px-5 sm:py-3.5 wide:col-span-1 wide:border-t-0 wide:border-l">
      <p className="m-0 text-[13px] text-muted">Điểm của bạn: <b className="font-mono text-[15px] font-semibold text-fg tabular-nums">{fmtDec2(score)}</b>/100</p>
      <dl className="m-0 mt-0.5 grid grid-cols-3 gap-3 sm:gap-4">
        {PARTS.map((p) => (
          <div key={p.key} className="flex min-w-0 flex-col">
            <dt className="order-3 mt-0.5 text-[13px] text-muted">{p.name}</dt>
            <dd className="order-1 m-0 font-mono text-[17px] leading-snug font-semibold whitespace-nowrap tabular-nums sm:text-[19px]">
              {fmtDec2(parts[p.key])}<span className="text-[13px] text-muted">/{fmtInt(p.max)}</span>
            </dd>
            <dd className="order-2 m-0 mt-1 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
              <span className={cx("block h-full rounded-full transition-[width] duration-300", p.bg)} style={{ width: `${(100 * parts[p.key]) / p.max}%` }} />
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export const LeagueMe = memo(function LeagueMe({ race, session, ended }: { race: LeagueRace; session: number; ended: boolean }) {
  const m = latestAt(race.mine, session);
  const you = race.runners.find((r) => r.you);
  const p = m && you?.points.find((x) => x.s === m.s);
  if (!m || !you || !p) {
    return (
      <section aria-label="Vị trí của bạn" className="game-card rounded-2xl px-4 py-3.5 text-sm text-muted sm:px-5">
        {ended ? "Bạn không có tên trên bảng chung cuộc." : "Hạng của bạn có sau phiên xếp hạng kế tiếp."}
      </section>
    );
  }
  const score = race.format === "score";
  const unit = score ? "điểm" : "điểm %";
  const frame = race.frames.find((f) => f.s === m.s);
  const final = ended && m.s === race.last;
  const note = m.above
    ? m.lagging ? `kém nhiều nhất ở ${partName(m.lagging.part)}: ${fmtDec2(m.lagging.points)} điểm`
      : m.below ? `trên hạng ${fmtInt(m.below.rank)}: ${fmtDec2(m.below.gap)} ${unit}` : null
    : m.below ? `hơn hạng ${fmtInt(m.below.rank)}, ${m.below.nickname}` : null;
  const gap = m.above ?? m.below;
  return (
    <section aria-label="Vị trí của bạn" className={cx("game-card grid min-w-0 grid-cols-2 overflow-hidden rounded-2xl",
      score ? "wide:grid-cols-[auto_1.75fr_1fr_1.25fr]" : "wide:grid-cols-[auto_1fr_1fr_1.25fr]")}>
      <div className="col-span-2 flex items-center gap-3.5 bg-pos-soft px-4 py-3 sm:px-5 wide:col-span-1 wide:pr-8">
        <AvatarBadge avatar={you.avatar} seed={you.nickname} size={54} />
        <div className="min-w-0">
          <p className="m-0 text-[13px] whitespace-nowrap text-muted">{final ? "Hạng chung cuộc" : "Hạng của bạn"}</p>
          <p className="m-0 flex items-baseline gap-2 font-mono text-[25px] leading-snug font-semibold tabular-nums">
            <span>{fmtInt(p.rank)}<span className="text-sm text-muted">/{fmtInt(frame?.entrants)}</span></span>
            <Moved places={p.moved} />
          </p>
        </div>
      </div>
      {score && p.parts && p.score != null && <Score score={p.score} parts={p.parts} />}
      <RaceCell label={final ? "ROI chung cuộc" : "ROI tạm tính"}
        note={score ? (m.vs_index_pct == null ? "Chưa có giá VN-Index" : `${m.vs_index_pct >= 0 ? "hơn" : "kém"} VN-Index ${fmtDec2(Math.abs(m.vs_index_pct))} điểm %`)
          : `sụt giảm lớn nhất ${fmtDec2(p.max_drawdown_pct)}%`}>
        <span className={roiTone(p.roi_pct)}>{fmtPct2(p.roi_pct)}</span>
      </RaceCell>
      {!score && (
        <RaceCell label="So với VN-Index" className="border-l" note={m.vs_index_pct == null ? "Chưa có giá VN-Index" : m.vs_index_pct >= 0 ? "đang hơn thị trường" : "đang kém thị trường"}>
          {m.vs_index_pct == null ? "—" : <><span className={roiTone(m.vs_index_pct)}>{fmtSignedDec2(m.vs_index_pct)}</span><RaceUnit>điểm %</RaceUnit></>}
        </RaceCell>
      )}
      <RaceCell label={m.above ? `Cách hạng ${fmtInt(m.above.rank)}, ${m.above.nickname}` : gap ? (final ? "Bạn về nhất" : "Bạn đang dẫn đầu") : "Vị trí"}
        className={score ? "border-l" : "max-wide:col-span-2"} note={note}>
        {gap ? <>{fmtDec2(gap.gap)}<RaceUnit>{unit}</RaceUnit></> : <span className="font-sans text-lg sm:text-xl">Chưa có đối thủ</span>}
      </RaceCell>
    </section>
  );
});
