"use client";

// So găng với một thành viên ở phiên đang xem: từng phần điểm (thể thức Kỷ luật), ROI, sụt giảm, số phiên đứng trên.
import { memo } from "react";
import { arenaPanel } from "@/components/contests/arena";
import { roiTone } from "@/components/contests/contestUi";
import { cx } from "@/components/ui/Card";
import { fmtDec2, fmtInt, fmtPct2 } from "@/lib/format";
import { latestAt } from "@/lib/race";
import type { LeagueRace } from "@/lib/types";
import { PARTS, badgeText } from "./parts";

interface DuelProps { race: LeagueRace; session: number; rival: number | null; pick: (runner: number | null) => void; playing: boolean }

/** Màu người ở số đếm, tổng điểm; ROI theo dấu và sụt giảm trung tính thì truyền `tones` */
function Pair({ name, a, b, rival, tones = ["text-pos", "text-jersey-climb"] }: { name: string; a: string; b: string; rival: string; tones?: [string, string] }) {
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-baseline gap-3">
      <dt className="order-2 text-[13px] text-muted">{name}</dt>
      <dd className={cx("order-1 m-0 font-mono text-base font-semibold tabular-nums", tones[0])}><span className="sr-only">Bạn: </span>{a}</dd>
      <dd className={cx("order-3 m-0 text-right font-mono text-base font-semibold tabular-nums", tones[1])}><span className="sr-only">{rival}: </span>{b}</dd>
    </div>
  );
}

export const LeagueDuel = memo(function LeagueDuel({ race, session, rival: picked, pick, playing }: DuelProps) {
  const score = race.format === "score";
  const frame = latestAt(race.frames, session);
  const me = race.runners.find((r) => r.you);
  const rival = picked != null ? race.runners[picked] : null;
  const a = frame && me?.points.find((p) => p.s === frame.s), b = frame && rival?.points.find((p) => p.s === frame.s);
  // Đếm phiên theo hạng đã lưu: không có hai người cùng hạng
  const both = rival && frame && me ? me.points.flatMap((p) => { const q = rival.points.find((x) => x.s === p.s); return q && p.s <= frame.s ? [p.rank < q.rank] : []; }) : [];
  const won = both.filter(Boolean).length;
  const down = (x: number) => fmtPct2(x === 0 ? 0 : -x);
  return (
    <section aria-labelledby="league-duel-h" aria-live={playing ? "off" : "polite"} className={arenaPanel}>
      <div className="flex min-h-10 items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 id="league-duel-h" className="m-0 truncate text-[17px] font-semibold">{rival ? `Bạn và ${rival.nickname}` : "So găng"}</h2>
          {b && b.badges.length > 0 && <p className="m-0 truncate text-[13px] text-medal-gold-fg"><span className="sr-only">Huy hiệu của {rival?.nickname}: </span>{badgeText(b.badges)}</p>}
        </div>
        {rival && <button type="button" onClick={() => pick(null)} className="h-10 flex-none rounded-lg border border-line-strong px-3 text-[13px] font-semibold hover:border-muted focus-visible:outline-2 focus-visible:outline-pos">Bỏ chọn</button>}
      </div>
      {!rival ? (
        <p className="m-0 text-sm text-muted">
          {race.runners.length < 2 ? "Có từ khi nhóm có hai người trên bảng xếp hạng."
            : `Chọn một thành viên ở bảng xếp hạng để xem ${score ? "hai bên hơn kém nhau ở phần điểm nào" : "ROI, sụt giảm của hai bên"} và ai đứng trên nhiều phiên hơn.`}
        </p>
      ) : !b ? <p className="m-0 text-sm text-muted">Người này chưa vào giải ở phiên đang xem.</p>
        : !a ? <p className="m-0 text-sm text-muted">Bạn chưa có hạng ở phiên đang xem.</p> : (
          <dl className="m-0 flex flex-col gap-2.5 text-sm">
            {a.parts && b.parts && PARTS.map((p) => (
              <div key={p.key}>
                <Pair name={p.name} a={fmtDec2(a.parts?.[p.key])} b={fmtDec2(b.parts?.[p.key])} rival={rival.nickname} tones={["", ""]} />
                <div className="mt-1 grid grid-cols-2 gap-[3px]" aria-hidden="true">
                  {[a, b].map((x, i) => (
                    <span key={i} className={cx("flex h-2 overflow-hidden rounded bg-line", i === 0 && "justify-end")}>
                      <span className={cx("h-full transition-[width] duration-300", p.bg)} style={{ width: `${(100 * (x.parts?.[p.key] ?? 0)) / p.max}%` }} />
                    </span>
                  ))}
                </div>
              </div>
            ))}
            {score && <Pair name="Tổng điểm" a={fmtDec2(a.score)} b={fmtDec2(b.score)} rival={rival.nickname} />}
            <Pair name="ROI" a={fmtPct2(a.roi_pct)} b={fmtPct2(b.roi_pct)} rival={rival.nickname} tones={[roiTone(a.roi_pct), roiTone(b.roi_pct)]} />
            <Pair name="Sụt giảm" a={down(a.max_drawdown_pct)} b={down(b.max_drawdown_pct)} rival={rival.nickname} tones={["", ""]} />
            <Pair name="Phiên có lệnh" a={fmtInt(a.active)} b={fmtInt(b.active)} rival={rival.nickname} />
            <Pair name="Số phiên đứng trên" a={fmtInt(won)} b={fmtInt(both.length - won)} rival={rival.nickname} />
          </dl>
        )}
    </section>
  );
});
