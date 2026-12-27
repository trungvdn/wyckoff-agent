"use client";

// Chơi gì bây giờ? (#103, tab Sảnh chơi): bốn Thử thách Thực chiến có Giọt Sương ở thẻ lớn, bảy trò luyện nhanh ở hàng nhỏ, lọc theo thời gian
// đang có. Mỗi trò một tranh (art/covers.ts) có một chi tiết cử động khi rê; cả thẻ là một link. Kỷ lục do server trả (`stats`).
// Thông số là hàng nhãn có icon; thẻ lớn có dòng Giọt Sương (điều kiện đủ câu ở tooltip) và thanh chân. docs/games.md#thẻ-trò-chơi.
import { ChevronRight, Clock, Trophy } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtCountdown } from "@/lib/format";
import type { GameId, GameStat } from "@/lib/games/arcade";
import type { PulseSummary } from "@/lib/games/pulse";
import { GameCover } from "./art/GameCover";
import { GAMES, type GameInfo, type Level } from "./games";
import { DewDropIcon, PILL, SeedPill } from "./RewardIcons";
import { CARD_CTA, HEAD, HEADING } from "./styles";

const TIMES = [
  { label: "Tất cả", min: 0, max: 99 }, { label: "1–2 phút", min: 1, max: 2 }, { label: "3 phút", min: 3, max: 3 }, { label: "4–5 phút", min: 4, max: 5 },
];
const CARD = "art-card group relative";
const LEVEL: Record<Level, string> = {
  "Dễ": "border-level-easy/20 bg-level-easy/10 text-level-easy", "Vừa": "border-level-mid/20 bg-level-mid/10 text-level-mid", "Khó": "border-level-hard/20 bg-level-hard/10 text-level-hard",
};
/** Link phủ cả thẻ */
const COVER_LINK = "text-fg after:absolute after:inset-0 after:rounded-[14px] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-4 focus-visible:after:outline-pos";

export function GameShowcase({ stats, pulse, failed }: { stats: Record<GameId, GameStat> | null; pulse: PulseSummary | null; /** Sảnh tải lỗi: không giữ khung chờ kỷ lục mãi */ failed: boolean }) {
  const [time, setTime] = useState(0);
  const { min, max } = TIMES[time];
  const shown = GAMES.filter((g) => g.minutes >= min && g.minutes <= max);
  const challenges = shown.filter((g) => g.challenge), practice = shown.filter((g) => !g.challenge);
  /** Thành tích của người chơi; null là chưa chơi */
  const best = (g: GameInfo) => (stats?.[g.id] ? g.record(stats[g.id]) : null);
  const blank = stats ? "Chưa chơi" : failed ? "—" : <Skeleton className="inline-block h-3.5 w-28 align-middle" />;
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
              {/* Tên và mô tả ở trên, thông số và Giọt Sương ở đáy: các thẻ cùng hàng thẳng nhau dù tên một hay hai dòng */}
              <div className="flex flex-1 flex-col justify-between">
                <div>
                  <h3 className="m-0 mt-3.5 text-[19px] leading-tight font-bold tracking-[-0.01em] text-balance"><Link href={g.href} className={COVER_LINK}>{g.name}</Link></h3>
                  <p className="m-0 mt-0.5 line-clamp-2 text-[15px] leading-[1.4] text-fg-2">{g.skill}</p>
                </div>
                <div>
                  <Specs g={g} className="mt-2" />
                  {g.challenge && (
                    // Nằm trên link phủ thẻ để rê, bấm được; đang mở thì nổi trên thẻ bên cạnh
                    <div className="relative z-1 mt-2.5 flex w-fit max-w-full text-[13px] leading-5 hover:z-20 focus-within:z-20">
                      <HelpTip float term={`1–3 Giọt Sương · ${g.challenge.dew}`} label={
                        <><DewDropIcon size={15} /><span className="line-clamp-1 text-fg-2"><b className="font-semibold text-dewdrop tabular-nums">1–3 Giọt Sương</b> · {g.challenge.dew}</span></>
                      }>{g.challenge.how}</HelpTip>
                    </div>
                  )}
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3 text-xs tabular-nums">
                {best(g) ? <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-seedling"><Trophy aria-hidden size={13} className="shrink-0" /><span className="truncate">{best(g)}</span></span>
                  : <span className="text-faint">{blank}</span>}
                <span aria-hidden className={CARD_CTA}>{g.challenge?.cta}<ChevronRight size={14} strokeWidth={2.5} className="-mr-1 transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" /></span>
              </div>
            </li>
          ))}
        </ul>
      )}
      {practice.length > 0 && (
        <ul aria-label="Luyện nhanh" className={cx("m-0 grid list-none grid-cols-1 gap-x-6 p-0 sm:grid-cols-2 xl:grid-cols-3", challenges.length ? "mt-8.5" : "mt-5.5")}>
          {practice.map((g) => (
            <li key={g.id} className={cx(CARD, "grid grid-cols-[96px_minmax(0,1fr)] items-center gap-4 border-t border-line py-3.5 sm:grid-cols-[112px_minmax(0,1fr)] sm:py-4")}>
              <GameCover id={g.id} className="aspect-square rounded-xl" />
              <div>
                <h3 className="m-0 line-clamp-1 text-sm leading-5 font-bold"><Link href={g.href} className={COVER_LINK}>{g.name}</Link></h3>
                <p className="m-0 line-clamp-1 text-xs leading-[18px] text-muted">{g.skill}</p>
                <Specs g={g} className="mt-2" />
                <p className="m-0 mt-2 flex h-[22px] items-center text-[11px] text-muted tabular-nums">{g.id === "pulse" && pulse ? <PulseClock pulse={pulse} /> : <span className="truncate">{best(g) ?? blank}</span>}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Hàng nhãn thông số: thời lượng, độ khó (chỉ Thử thách Thực chiến), Hạt Mầm */
function Specs({ g, className }: { g: GameInfo; className?: string }) {
  const level = g.challenge?.level;
  return (
    <p className={cx("m-0 flex flex-wrap items-center gap-1.5", className)}>
      <span className={cx(PILL, "border-line-strong/60 bg-raised/80 text-fg-2")}><Clock aria-hidden size={11} />{g.minutes} phút</span>
      {level && <span className={cx(PILL, LEVEL[level])}><span className="sr-only">Độ khó </span>{level}</span>}
      <SeedPill text={g.reward} />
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
  return open ? <span className={cx(PILL, "border-pulse-open/20 bg-pulse-open/10 font-medium text-pulse-open")}>{pulse.voted ? "Đã gieo" : "Đang mở"} · Chốt sau {left}</span> : <span>Mở phiếu sau {left}</span>;
}
