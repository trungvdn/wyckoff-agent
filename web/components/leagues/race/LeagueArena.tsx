"use client";

// Phòng thi đấu giải nhóm (#102, docs/private-league.md#đường-đua): Đường đua (Cả nhóm hoặc Đối đầu) và bảng xếp hạng đi theo một
// phiên đang xem. Chưa có phiên nào xếp hạng thì hiện cách tính điểm và danh sách thành viên.
import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { monthPanel } from "@/components/contests/contestUi";
import { RaceEmpty, RaceError } from "@/components/contests/race/RaceView";
import { useRace } from "@/components/contests/race/useRace";
import { cx } from "@/components/ui/Card";
import { defaultRival, huesOf, lanesOf, pairWith } from "@/lib/contestMonth";
import { fmtInt } from "@/lib/format";
import { leagueRowsAt, type CrestFor } from "@/lib/leagueRace";
import type { LeagueDetail, LeagueRace } from "@/lib/types";
import { LeagueRaceBoard } from "./LeagueRaceBoard";
import { LeagueTrack } from "./LeagueTrack";
import { LeagueVersus } from "./LeagueVersus";
import { PARTS } from "./parts";

function Live({ race, lg, crest }: { race: LeagueRace; lg: LeagueDetail; crest: CrestFor }) {
  const state = useRace(race, 1);
  const { session, playing } = state;
  const latest = useMemo(() => leagueRowsAt(race, race.last), [race]);
  const rows = useMemo(() => leagueRowsAt(race, session), [race, session]);

  // Hai người thì mở thẳng Đối đầu. Mặc định mình với người liền trên; mình không có hạng thì hạng 1 với hạng 2
  const [duel, setDuel] = useState(latest.length === 2);
  const [chosen, setChosen] = useState<[number, number] | null>(null);
  const home = latest.find((x) => x.r.you)?.i ?? latest[0]?.i ?? 0;
  const pair = useMemo<[number, number] | null>(() => {
    if (chosen?.every((i) => latest.some((x) => x.i === i))) return chosen;
    const next = defaultRival(latest);
    return next == null ? null : [home, next];
  }, [chosen, latest, home]);
  const on = duel && pair != null;

  const lanes = useMemo(() => lanesOf(latest), [latest]);
  const hues = useMemo(() => huesOf(latest), [latest]);
  /** Cả nhóm: mình `pos`, người khác một trong bảy màu theo bảng mới nhất. Đối đầu: trái `pos`, phải vàng */
  const color = useCallback((i: number) => {
    if (on) return i === pair?.[0] ? "var(--color-pos)" : "var(--color-medal-gold-fg)";
    return race.runners[i].you ? "var(--color-pos)" : `var(--color-lane-${hues.get(i) ?? 1})`;
  }, [on, pair, hues, race]);

  const track = useRef<HTMLDivElement>(null);
  const show = useCallback(() => {
    setDuel(true);
    // Đường đua nằm trên bảng nên bấm từ bảng thì đưa về đầu khối
    const top = track.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) track.current?.scrollIntoView({ block: "start" });
  }, []);
  const pick = useCallback((x: { i: number }) => {
    const rival = x.i === home ? defaultRival(latest) : x.i;
    if (rival == null) return;
    setChosen([home, rival]);
    show();
  }, [home, latest, show]);

  return (
    <>
      <div ref={track} className="min-w-0 scroll-mt-20">
        <LeagueTrack race={race} state={state} rows={rows} people={latest} lanes={lanes} pair={pair} duel={on} color={color} crest={crest} owner={lg.owner} ended={lg.status === "ended" && session === race.last}
          onMode={setDuel} onPick={pick} onPair={(k, i) => pair && setChosen(pairWith(pair, k, i))} />
      </div>
      <LeagueRaceBoard race={race} session={session} rows={rows} pair={on ? pair : null} ended={lg.status === "ended"} playing={playing} crest={crest} pick={pick} onDuel={pair ? show : undefined} />
    </>
  );
}

/** Đang diễn ra mà chưa có phiên nào xếp hạng */
function Waiting({ lg, crest }: { lg: LeagueDetail; crest: CrestFor }) {
  const me = lg.member_list.find((m) => m.you);
  const other = lg.member_list.find((m) => m.owner && !m.you) ?? lg.member_list.find((m) => !m.you);
  const ready = lg.member_list.filter((m) => m.agreed).length;
  const side = (m: LeagueDetail["member_list"][number]) => ({
    nickname: m.nickname, badge: m.you ? "Bạn" : m.owner ? "Chủ phòng" : null, crest: crest(m.nickname, m.you), value: "—", note: m.agreed ? "Sẵn sàng" : "Chờ đồng ý luật",
  });
  return (
    <section aria-labelledby="league-wait-h" className={cx(monthPanel, "min-w-0 overflow-hidden")}>
      {me && other && <LeagueVersus left={side(me)} right={side(other)}><p className="m-0 text-xs text-fg-2">Chờ xếp hạng</p></LeagueVersus>}
      <div className="p-4 sm:p-6">
        <h2 id="league-wait-h" className="m-0 text-base font-semibold tracking-tight sm:text-[19px]">Chờ kết quả xếp hạng đầu tiên</h2>
        <p className="mt-2 mb-5 text-sm text-muted">{fmtInt(ready)} thành viên đã sẵn sàng. Biểu đồ và thứ hạng hiện sau khi phiên đầu tiên được xếp hạng.</p>
        {lg.format === "score" ? (
          <dl className="m-0 text-sm">
            {PARTS.map((p) => (
              <div key={p.key} className="grid grid-cols-[90px_minmax(0,1fr)_auto] gap-3 border-t border-line py-3 sm:grid-cols-[1fr_1.4fr_1fr]">
                <dt className={cx("font-semibold", p.fg)}>{p.name}</dt><dd className="m-0 text-muted">{p.hint}</dd><dd className="m-0 text-right font-semibold tabular-nums">{fmtInt(p.max)} điểm</dd>
              </div>
            ))}
          </dl>
        ) : <p className="m-0 border-t border-line pt-3 text-sm text-muted">Xếp theo ROI, bằng ROI thì sụt giảm thấp hơn đứng trên.</p>}
      </div>
    </section>
  );
}

/** `members`: danh sách thành viên, thay cho bảng khi chưa có hạng */
export function LeagueArena({ race, lg, crest, members }: { race: LeagueRace | null; lg: LeagueDetail; crest: CrestFor; members: ReactNode }) {
  if (race && race.frames.length > 0) return <Live race={race} lg={lg} crest={crest} />;
  return (
    <>
      {!race ? <RaceError /> : lg.status === "running" ? <Waiting lg={lg} crest={crest} />
        : <RaceEmpty text={lg.status === "canceled" ? "Giải đã hủy trước phiên đầu nên không có bảng xếp hạng." : "Giải kết thúc khi chưa có phiên nào được xếp hạng."} />}
      {members}
    </>
  );
}
