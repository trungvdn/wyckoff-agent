"use client";

// Phần thi đấu của giải Đang diễn ra ở /giai-dau: Đường đua điều khiển mọi khối bên dưới (kéo tới phiên nào thì hạng, áo,
// bảng, phân bố, diễn biến là của phiên đó). RaceTrackCard: chỉ Đường đua, cho trang chi tiết giải.
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/Button";
import type { ContestRace } from "@/lib/types";
import { arenaPanel } from "../arena";
import { RaceBoard } from "./RaceBoard";
import { RaceJerseys } from "./RaceJerseys";
import { RaceMe } from "./RaceMe";
import { RaceDuel, RaceFeed, RacePack } from "./RaceSide";
import { RaceTrack } from "./RaceTrack";
import { useRace } from "./useRace";

export function RaceError() {
  const router = useRouter();
  const [busy, start] = useTransition();
  return (
    <section role="alert" className={arenaPanel}>
      <h2 className="m-0 text-[17px] font-semibold">Chưa tải được Đường đua</h2>
      <p className="m-0 text-sm text-muted">Lệnh và thứ hạng của bạn không bị ảnh hưởng.</p>
      <Button variant="ghost" className="self-start" disabled={busy} onClick={() => start(() => router.refresh())}>{busy ? "Đang tải…" : "Thử lại"}</Button>
    </section>
  );
}

export function RaceEmpty({ text }: { text: string }) {
  return (
    <section className={arenaPanel}>
      <h2 className="m-0 text-[17px] font-semibold">Đường đua</h2>
      <p className="m-0 rounded-xl border border-dashed border-line-strong px-4 py-8 text-center text-sm text-muted">
        {text}
      </p>
    </section>
  );
}

function RaceBody({ race, code, joined }: { race: ContestRace; code: string; joined: boolean }) {
  const state = useRace(race);
  return (
    <>
      <RaceMe race={race} session={state.session} joined={joined} />
      <RaceTrack race={race} state={state} />
      <RaceJerseys race={race} session={state.session} />
      <div className="grid items-start gap-4 sm:gap-5 wide:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        <RaceBoard race={race} session={state.session} rival={state.rival} pick={state.pick} code={code} />
        <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
          <RaceDuel race={race} session={state.session} rival={state.rival} pick={state.pick} playing={state.playing} />
          <RacePack race={race} session={state.session} />
          <RaceFeed race={race} session={state.session} />
        </div>
      </div>
    </>
  );
}

export function RaceView({ race, code, joined }: { race: ContestRace | null; code: string; joined: boolean }) {
  if (!race) return <RaceError />;
  if (race.frames.length === 0) {
    return <RaceEmpty text={race.last > 0 ? "Bảng xếp hạng công bố ở lễ trao giải."
      : "Cuộc đua hiện sau phiên đầu tiên được xếp hạng. Đặt lệnh trong giải để có mặt từ vạch xuất phát."} />;
  }
  return <RaceBody race={race} code={code} joined={joined} />;
}

function TrackOnly({ race }: { race: ContestRace }) {
  return <RaceTrack race={race} state={useRace(race)} />;
}

export function RaceTrackCard({ race }: { race: ContestRace | null }) {
  if (!race) return <RaceError />;
  return race.frames.length === 0 ? null : <TrackOnly race={race} />;
}
