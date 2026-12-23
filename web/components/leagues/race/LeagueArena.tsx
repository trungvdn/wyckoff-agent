"use client";

// Phòng thi đấu giải nhóm (#102, docs/private-league.md#đường-đua): Đường đua điều khiển vị trí của mình, bảng và so găng.
// Các khối không theo phiên (tab, tổng kết, thành viên, bản tin, luật) truyền vào dạng element nên không vẽ lại khi phát.
import type { ReactNode } from "react";
import { RaceEmpty, RaceError } from "@/components/contests/race/RaceView";
import { RaceTrack, type TrackView } from "@/components/contests/race/RaceTrack";
import { useRace } from "@/components/contests/race/useRace";
import { cx } from "@/components/ui/Card";
import type { LeagueRace } from "@/lib/types";
import { LeagueDuel } from "./LeagueDuel";
import { LeagueMe } from "./LeagueMe";
import { LeagueRaceBoard } from "./LeagueRaceBoard";

export interface ArenaSlots {
  tabs: ReactNode;
  /** Lớp hiện, ẩn của phần Bảng xếp hạng theo tab trên điện thoại */
  boardCls: string;
  summaryMain: ReactNode;
  summarySide: ReactNode;
  members: ReactNode;
  aside: ReactNode;
}

const VIEWS: Record<LeagueRace["format"], TrackView[]> = { score: ["score", "roi", "rank"], roi: ["roi", "rank"] };

function Layout({ slots, me, track, board, duel }: { slots: ArenaSlots; me?: ReactNode; track: ReactNode; board?: ReactNode; duel?: ReactNode }) {
  const stack = "min-w-0 flex-col gap-4 sm:gap-5";
  return (
    <>
      {me}
      {slots.tabs}
      <div id="league-panel-bang" role="tabpanel" aria-labelledby="league-tab-bang" className={cx(stack, slots.boardCls)}>{track}</div>
      <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <div className={cx("flex", stack)}>
          {(slots.summaryMain || board) && <div className={cx(stack, slots.boardCls)}>{slots.summaryMain}{board}</div>}
          {slots.members}
        </div>
        <div className={cx("flex", stack)}>
          {duel && <div className={cx(stack, slots.boardCls)}>{duel}</div>}
          {slots.summarySide && <div className={cx(stack, slots.boardCls)}>{slots.summarySide}</div>}
          {slots.aside}
        </div>
      </div>
    </>
  );
}

function Live({ race, ended, slots }: { race: LeagueRace; ended: boolean; slots: ArenaSlots }) {
  const state = useRace(race);
  const { session, rival, pick, playing } = state;
  return (
    <Layout slots={slots}
      me={<LeagueMe race={race} session={session} ended={ended} />}
      track={<RaceTrack race={race} state={state} views={VIEWS[race.format]} />}
      board={<LeagueRaceBoard race={race} session={session} rival={rival} pick={pick} ended={ended} />}
      duel={<LeagueDuel race={race} session={session} rival={rival} pick={pick} playing={playing} />} />
  );
}

export function LeagueArena({ race, ended, canceled, slots }: { race: LeagueRace | null; ended: boolean; canceled: boolean; slots: ArenaSlots }) {
  if (!race) return <Layout slots={slots} track={<RaceError />} />;
  if (race.frames.length > 0) return <Live race={race} ended={ended} slots={slots} />;
  return <Layout slots={slots} track={<RaceEmpty text={canceled ? "Giải đã hủy trước phiên đầu nên không có bảng xếp hạng."
    : ended ? "Giải kết thúc khi chưa có phiên nào được xếp hạng."
      : "Cuộc đua hiện sau phiên đầu tiên được xếp hạng. Đặt lệnh trong giải để có mặt từ vạch xuất phát."} />} />;
}
