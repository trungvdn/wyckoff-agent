"use client";

// Chơi gì bây giờ? (#103, tab Sảnh chơi): bốn Thử thách Thực chiến có Giọt Sương ở thẻ lớn, bảy trò luyện nhanh ở hàng nhỏ, lọc theo thời gian
// đang có. Mỗi trò một tranh (art/covers.ts) có một chi tiết cử động khi rê; cả thẻ là một link. Kỷ lục do server trả (`stats`).
import Link from "next/link";
import { useEffect, useState } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtCountdown } from "@/lib/format";
import type { GameId, GameStat } from "@/lib/games/arcade";
import type { PulseSummary } from "@/lib/games/pulse";
import { GameCover } from "./art/GameCover";
import { GAMES, type GameInfo } from "./games";
import { ACTION, HEAD, HEADING } from "./styles";

const TIMES = [
  { label: "Tất cả", min: 0, max: 99 }, { label: "1–2 phút", min: 1, max: 2 }, { label: "3 phút", min: 3, max: 3 }, { label: "4–5 phút", min: 4, max: 5 },
];
const CARD = "art-card group relative";
/** Link phủ cả thẻ */
const COVER_LINK = "text-fg after:absolute after:inset-0 after:rounded-[14px] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-4 focus-visible:after:outline-pos";

export function GameShowcase({ stats, pulse, failed }: { stats: Record<GameId, GameStat> | null; pulse: PulseSummary | null; /** Sảnh tải lỗi: không giữ khung chờ kỷ lục mãi */ failed: boolean }) {
  const [time, setTime] = useState(0);
  const { min, max } = TIMES[time];
  const shown = GAMES.filter((g) => g.minutes >= min && g.minutes <= max);
  const challenges = shown.filter((g) => g.challenge), practice = shown.filter((g) => !g.challenge);
  const record = (g: GameInfo) => (stats ? ((stats[g.id] && g.record(stats[g.id])) ?? "Chưa chơi") : failed ? "—" : <Skeleton className="inline-block h-4 w-32 align-middle" />);
  return (
    <section aria-labelledby="arcade-games">
      <div className={cx(HEAD, "max-sm:flex-col max-sm:items-stretch max-sm:gap-3")}>
        <h2 id="arcade-games" className={HEADING}>Chơi gì bây giờ?</h2>
        <div role="group" aria-label="Lọc theo thời lượng" className="flex gap-0.5 rounded-[9px] bg-raised p-[3px]">
          {TIMES.map((t, i) => (
            <button key={t.label} type="button" aria-pressed={i === time} onClick={() => setTime(i)}
              className={cx("h-11 cursor-pointer rounded-[7px] px-1 text-sm whitespace-nowrap tabular-nums transition-colors max-sm:flex-1 sm:h-9 sm:px-3.5",
                i === time ? "bg-surface font-semibold text-fg shadow-(--shadow-art-control)" : "font-medium text-fg-2 hover:text-fg")}>{t.label}</button>
          ))}
        </div>
      </div>
      <p className="m-0 mt-0.5 max-w-[70ch] text-[15px] text-fg-2">Bốn thử thách có Giọt Sương, bảy trò luyện nhanh. Trò nào cũng tính điểm hạng.</p>

      {challenges.length > 0 && (
        <ul aria-label="Thử thách có Giọt Sương" className="m-0 mt-5.5 grid list-none grid-cols-1 gap-x-6 gap-y-7 p-0 sm:grid-cols-2 xl:grid-cols-4">
          {challenges.map((g) => (
            <li key={g.id} className={cx(CARD, "flex flex-col")}>
              <GameCover id={g.id} className="aspect-[5/3] rounded-[14px]" />
              <h3 className="m-0 mt-3.5 text-[19px] leading-tight font-bold tracking-[-0.01em] text-balance"><Link href={g.href} className={COVER_LINK}>{g.name}</Link></h3>
              <p className="m-0 text-[15px] text-fg-2">{g.skill}</p>
              <Meta g={g} className="mt-1.5" />
              <p className="m-0 mt-1.5 text-[15px] font-semibold text-dew tabular-nums">1–3 Giọt Sương <span className="font-normal text-fg-2">khi {g.challenge?.dew}</span></p>
              <div className="mt-auto flex items-center justify-between gap-3 pt-3 text-sm text-muted tabular-nums">
                <span>{record(g)}</span>
                <span aria-hidden className={cx(ACTION, "group-hover:border-pos group-hover:bg-pos group-hover:text-on-pos")}>{g.challenge?.cta}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
      {practice.length > 0 && (
        <ul aria-label="Luyện nhanh" className={cx("m-0 grid list-none grid-cols-1 gap-x-6 p-0 sm:grid-cols-2 xl:grid-cols-3", challenges.length ? "mt-8.5" : "mt-5.5")}>
          {practice.map((g) => (
            <li key={g.id} className={cx(CARD, "grid grid-cols-[104px_minmax(0,1fr)] items-center gap-4 border-t border-line py-3.5 sm:grid-cols-[148px_minmax(0,1fr)] sm:py-4.5")}>
              <GameCover id={g.id} className="aspect-square rounded-xl" />
              <div>
                <h3 className="m-0 text-base leading-tight font-bold tracking-[-0.01em] text-balance"><Link href={g.href} className={COVER_LINK}>{g.name}</Link></h3>
                <p className="m-0 mt-0.5 text-sm leading-[1.4] text-fg-2">{g.skill}</p>
                <Meta g={g} className="mt-1.5" />
                <p className="m-0 mt-0.5 text-sm text-muted tabular-nums">{g.id === "pulse" && pulse ? <PulseClock pulse={pulse} /> : record(g)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Meta({ g, className }: { g: GameInfo; className?: string }) {
  return (
    <p className={cx("m-0 flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-muted tabular-nums", className)}>
      <span><b className="font-semibold text-fg">{g.minutes}</b> phút</span>
      {g.challenge && <span>{g.challenge.level}</span>}
      <span>Hạt Mầm <b className="font-semibold text-fg">{g.reward}</b></span>
    </p>
  );
}

/** Phiếu Dự Đoán Phiên Mai: đang mở thì đếm tới giờ chốt, chưa mở thì đếm tới giờ mở phiếu kế tiếp. */
function PulseClock({ pulse }: { pulse: PulseSummary }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = window.setInterval(tick, 1000), first = window.setTimeout(tick, 0);
    return () => { window.clearInterval(id); window.clearTimeout(first); };
  }, []);
  const open = pulse.status === "open";
  const left = now == null ? "--:--:--" : fmtCountdown(Math.max(0, Date.parse(open ? pulse.lock_at : pulse.opens_at) - now));
  return <span className="font-semibold text-medal-gold-fg">{open ? `${pulse.voted ? "Đã gieo" : "Đang mở"}, chốt sau ${left}` : `Mở phiếu sau ${left}`}</span>;
}
