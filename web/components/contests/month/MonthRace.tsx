"use client";

// Giải tháng Đang diễn ra (docs/contests.md#đường-đua): banner có bục, dải bốn số, Đường đua (Cả nhóm hoặc Đối đầu) cạnh Bảng
// xếp hạng. Tất cả đi theo một phiên đang xem; kéo hoặc phát lại ở Đường đua thì cả trang đổi theo. Khi đóng băng, số của người khác dừng ở phiên công khai.
import { useCallback, useMemo, useRef, useState } from "react";
import { crestOf, defaultRival, huesOf, lanesOf, mineAt, pairWith, publicSession, rowsAt, type MonthRow } from "@/lib/contestMonth";
import { fmtDate } from "@/lib/format";
import type { ContestOverviewItem, ContestRace, ContestsOverview } from "@/lib/types";
import { RaceEmpty, RaceError } from "../race/RaceView";
import { useRace } from "../race/useRace";
import { MonthBanner } from "./MonthBanner";
import { MonthBoard } from "./MonthBoard";
import { MonthRibbon } from "./MonthRibbon";
import { MonthTrack } from "./MonthTrack";

interface Props { c: ContestOverviewItem; data: ContestsOverview; onRules: () => void }

function Live({ c, data, race, onRules }: Props & { race: ContestRace }) {
  const state = useRace(race, 1);
  const { session } = state;
  const shown = publicSession(race, session);
  const latest = useMemo(() => rowsAt(race, race.public_to), [race]);
  const rows = useMemo(() => rowsAt(race, shown), [race, shown]);
  const ranks = useMemo(() => new Map(latest.map((x) => [x.i, x.p.rank])), [latest]);
  // Màu theo hạng mới nhất, không đổi khi xem lại, để một người giữ một màu ở mọi phiên
  const crest = useCallback((x: Pick<MonthRow, "i" | "r">) => crestOf(x.r.nickname, x.r.you, ranks.get(x.i)), [ranks]);

  // Đối đầu: mặc định mình với người liền trên; chưa tham gia thì hạng 1 với hạng 2
  const [duel, setDuel] = useState(false);
  const [chosen, setChosen] = useState<[number, number] | null>(null);
  const home = latest.find((x) => x.r.you)?.i ?? latest[0].i;
  const pair = useMemo<[number, number] | null>(() => {
    if (chosen?.every((i) => ranks.has(i))) return chosen;
    const next = defaultRival(latest);
    return next == null ? null : [home, next];
  }, [chosen, ranks, latest, home]);

  const lanes = useMemo(() => lanesOf(latest), [latest]);
  const hues = useMemo(() => huesOf(latest), [latest]);
  /** Màu đường: mình `pos`, người khác một trong bảy màu theo bảng mới nhất. Đối đầu thì bên trái luôn `pos` */
  const color = useCallback((i: number) => {
    if (duel && i === pair?.[0]) return "var(--color-pos)";
    if (!race.runners[i].you) return `var(--color-lane-${hues.get(i) ?? 1})`;
    return duel ? "var(--color-lane-1)" : "var(--color-pos)";
  }, [duel, pair, hues, race]);

  const track = useRef<HTMLDivElement>(null);
  const pick = useCallback((x: Pick<MonthRow, "i">) => {
    const rival = x.i === home ? defaultRival(rows) : x.i;
    if (rival == null || rival === home) return;
    setChosen([home, rival]);
    setDuel(true);
    if (window.matchMedia("(max-width: 1023px)").matches) track.current?.scrollIntoView({ block: "start" });
  }, [home, rows]);
  const day = fmtDate(race.sessions[shown - 1]);
  const frozen = session > race.public_to;

  return (
    <>
      <MonthBanner c={c} data={data} onRules={onRules} session={session} replay={session < race.last} top={rows.slice(0, 3)} crest={crest} pick={pick}>
        {c.joined && (
          <MonthRibbon mine={mineAt(race, session)} rows={rows} entrants={race.frames.find((f) => f.s === shown)?.entrants ?? rows.length}
            need={race.min_active_sessions} warning={c.warning} />
        )}
      </MonthBanner>
      <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1.14fr)_minmax(0,1fr)]">
        <div ref={track} className="grid min-w-0 scroll-mt-20">
          <MonthTrack race={race} state={state} rows={rows} lanes={lanes} pair={pair} duel={duel} color={color}
            onMode={setDuel} onPick={pick} onPair={(side, i) => pair && setChosen(pairWith(pair, side, i))} />
        </div>
        <MonthBoard rows={rows} caption={frozen ? `Đóng băng ở phiên ${day}` : `${session === race.last ? "Chốt phiên" : "Xem lại"} ${day}`}
          need={race.min_active_sessions} code={c.code} pair={duel ? pair : null} color={color} playing={state.playing} crest={crest} pick={pick} />
      </div>
    </>
  );
}

export function MonthRace({ race, ...props }: Props & { race: ContestRace | null }) {
  if (race && race.frames.length > 0) return <Live race={race} {...props} />;
  return (
    <>
      <MonthBanner {...props} />
      {race ? (
        <RaceEmpty text={race.last > 0 ? "Bảng xếp hạng công bố ở lễ trao giải."
          : "Cuộc đua hiện sau phiên đầu tiên được xếp hạng. Đặt lệnh trong giải để có mặt từ vạch xuất phát."} />
      ) : <RaceError />}
    </>
  );
}
