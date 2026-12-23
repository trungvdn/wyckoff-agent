"use client";

// Tổng kết chuyến đi của Tín Hiệu Vĩ Mô (#103): danh hiệu, Hạt Mầm, tin từng chặng kèm số hái được trên số tối đa. Pháo giấy cho
// danh hiệu cao nhất.
import { Sprout } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { CAPTAIN, isWhole, livesLeft, rankOf, seedsOf, type StageLog } from "@/lib/games/macroSignal";
import { LIVES, WHOLE_BONUS, maxGain } from "@/lib/games/macroSignalCases";
import { useCountUp } from "@/lib/games/useCountUp";
import { GAMES_HREF } from "@/lib/market";

const CONFETTI = ["--color-confetti-gold", "--color-confetti-amber", "--color-confetti-teal", "--color-confetti-silver"];

export function SignalSummary({ log, best, newRecord, receipt, onAgain }: { log: StageLog[]; best: number; newRecord: boolean; receipt: React.ReactNode; onAgain: () => void }) {
  const rank = rankOf(log);
  const lives = livesLeft(log);
  const shown = useCountUp(seedsOf(log), 900, 250);
  const celebrate = rank === CAPTAIN;
  const again = useRef<HTMLButtonElement>(null);
  useEffect(() => again.current?.focus({ preventScroll: true }), []);

  useEffect(() => {
    if (!celebrate) return;
    let stopped = false;
    let reset: (() => void) | undefined;
    const timer = window.setTimeout(async () => {
      const { default: confetti } = await import("canvas-confetti");
      if (stopped) return;
      reset = () => confetti.reset();
      const css = getComputedStyle(document.documentElement);
      confetti({ particleCount: 80, spread: 70, startVelocity: 32, gravity: 1.1, scalar: 0.85, ticks: 200, origin: { x: 0.5, y: 0.3 },
        colors: CONFETTI.map((t) => css.getPropertyValue(t).trim()).filter(Boolean), disableForReducedMotion: true, zIndex: 60 });
    }, 450);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      reset?.();
    };
  }, [celebrate]);

  return (
    <section aria-labelledby="signal-summary" className="game-card-hi mx-auto flex w-full max-w-[820px] animate-game-rise flex-col gap-4 rounded-2xl px-3.5 py-5 sm:p-7">
      <header className="flex flex-col items-center gap-1 text-center">
        <h1 id="signal-summary" className="m-0 text-[28px] leading-tight font-bold text-balance text-fg sm:text-[38px]">{rank}</h1>
        <p className="m-0 flex items-center gap-2 text-[28px] leading-tight font-bold text-pos tabular-nums"><Sprout className="size-7" aria-hidden />+{fmtInt(Math.round(shown))}</p>
        <p className="m-0 text-base text-fg-2">
          {lives === 0 ? `Thuyền đắm ở chặng ${log.length}` : isWhole(log) ? `Thuyền nguyên vẹn, thưởng thêm +${WHOLE_BONUS}` : `Về bến với ${lives} trên ${LIVES} mạng`}
        </p>
        <p className={cx("m-0 text-sm", newRecord ? "font-semibold text-medal-gold" : "text-muted")}>{newRecord ? "Kỷ lục mới!" : <>Kỷ lục <span className="tabular-nums">{fmtInt(best)}</span></>}</p>
        {receipt}
      </header>
      <ol className="m-0 grid list-none gap-1.5 p-0">
        {log.map((l, i) => (
          <li key={i} className="flex items-center gap-3 rounded-xl bg-sunken px-3.5 py-2.5 text-[15px] leading-snug text-fg-2">
            <span className="w-4 shrink-0 font-mono font-bold text-fg tabular-nums">{i + 1}</span>
            <span className="min-w-0 flex-1">{l.stage.news.map((n, k) => <span key={n.title}>{k > 0 && " · "}{n.push ? n.title : <s title="Tin nhiễu">{n.title}</s>}</span>)}</span>
            {l.lost > 0 && <span className="shrink-0 text-sm font-semibold text-verdict-rich tabular-nums">-{l.lost} mạng</span>}
            <span className="shrink-0 font-bold text-pos tabular-nums">{fmtInt(l.gain)}/{fmtInt(maxGain(l.stage))}</span>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Link href={GAMES_HREF} className="inline-flex h-11 items-center px-3 text-sm font-semibold text-fg-2 hover:text-fg">Trò chơi khác</Link>
        <Button ref={again} onClick={onAgain}>Ra khơi lần nữa</Button>
      </div>
    </section>
  );
}
