"use client";

// Khối dùng chung của Đường đua: lỗi tải, chưa có phiên xếp hạng, và biểu đồ riêng cho trang chi tiết giải
// (RaceTrackCard). Trang Giải tháng dùng ../month/MonthRace.tsx.
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/Button";
import type { ContestRace } from "@/lib/types";
import { arenaPanel } from "../arena";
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

function TrackOnly({ race }: { race: ContestRace }) {
  return <RaceTrack race={race} state={useRace(race)} />;
}

export function RaceTrackCard({ race }: { race: ContestRace | null }) {
  if (!race) return <RaceError />;
  return race.frames.length === 0 ? null : <TrackOnly race={race} />;
}
