"use client";

// Tổng kết sau 5 vụ (#103): danh hiệu, Hạt Mầm, năm tập hồ sơ, thói quen nhìn vào báo cáo nào và một lời khuyên.
// Pháo giấy một đợt khi phá từ 3 vụ hoặc lập kỷ lục; giảm chuyển động thì không bắn.
import { Sprout } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { VERDICT, habitOf, rankOf, type CaseResult } from "@/lib/games/redflag";
import { ROUNDS } from "@/lib/games/redflagCases";
import { useCountUp } from "@/lib/games/useCountUp";
import { GAMES_HREF, lessonHref } from "@/lib/market";
import { SeedReceipt, type Receipt } from "../arcade/SeedReceipt";
import { GHOST, PRIMARY } from "./styles";

const CONFETTI = ["--color-confetti-gold", "--color-confetti-amber", "--color-confetti-teal", "--color-confetti-silver"];

export function RedFlagSummary({ results, score, best, newRecord, receipt, onNewRun }: {
  results: CaseResult[];
  score: number;
  best: number;
  newRecord: boolean;
  /** Kết quả cộng Hạt Mầm vào ví chung */
  receipt: Receipt | null;
  onNewRun: () => void;
}) {
  const solved = results.filter((r) => r.correct).length;
  const proofs = results.filter((r) => r.proof).length;
  const shown = useCountUp(score, 900, 200);
  const habit = habitOf(results);

  useEffect(() => {
    if (solved < 3 && !newRecord) return;
    let reset: (() => void) | undefined;
    let stopped = false;
    const timer = window.setTimeout(async () => {
      const { default: confetti } = await import("canvas-confetti");
      if (stopped) return;
      reset = () => confetti.reset();
      const css = getComputedStyle(document.documentElement);
      confetti({ particleCount: solved === ROUNDS ? 90 : 55, spread: 70, startVelocity: 32, gravity: 1.1, scalar: 0.85, ticks: 200,
        origin: { x: 0.5, y: 0.3 }, colors: CONFETTI.map((t) => css.getPropertyValue(t).trim()).filter(Boolean), disableForReducedMotion: true, zIndex: 60 });
    }, 450);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      reset?.();
    };
  }, [solved, newRecord]);
  return (
    <div className="flex animate-game-rise flex-col gap-4">
      <section aria-labelledby="redflag-summary" className="game-card flex flex-col gap-4 rounded-2xl p-4 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h1 id="redflag-summary" className="m-0 text-[32px] leading-tight font-bold tracking-tight text-fg sm:text-[42px]">{rankOf(solved)}</h1>
            <p className="m-0 text-base text-fg-2 tabular-nums">{solved}/{ROUNDS} kết luận đúng, {proofs}/{ROUNDS} bằng chứng đúng</p>
          </div>
          <p className="m-0 sm:text-right">
            <span className="flex items-center gap-2 text-[28px] leading-tight font-bold text-fg tabular-nums"><Sprout className="size-7 text-pos" aria-hidden />+{fmtInt(Math.round(shown))} Hạt Mầm</span>
            <span className={cx("text-sm tabular-nums", newRecord ? "font-semibold text-medal-gold" : "text-muted")}>{newRecord ? "Kỷ lục mới của bạn" : `Kỷ lục của bạn: ${fmtInt(best)}`}</span>
          </p>
        </div>
        <SeedReceipt receipt={receipt} className="items-start [&>p]:justify-start [&>p]:text-left" />
        <div className="flex flex-wrap gap-2.5">
          <button type="button" autoFocus onClick={onNewRun} className={PRIMARY}>Mở bộ hồ sơ mới</button>
          <Link href={GAMES_HREF} className={cx(GHOST, "min-h-12 hover:border-game-redflag hover:text-fg")}>Chơi trò khác</Link>
        </div>
      </section>

      <ol aria-label="Năm hồ sơ đã điều tra" className="m-0 grid list-none grid-cols-2 gap-2.5 p-0 md:grid-cols-5">
        {results.map((r) => (
          <li key={r.c.id} className="flex min-w-0 flex-col gap-1.5 rounded-xl rounded-tl-none border border-game-redflag/30 bg-game-paper p-3.5">
            <span className={cx("text-[15px] font-bold tabular-nums", r.correct ? "text-game-solved" : "text-game-missed")}>{r.correct ? "Phá án" : r.choice ? "Bỏ lọt" : "Hết giờ"}, +{fmtInt(r.points)}</span>
            <b className="leading-tight text-fg">{r.c.name}</b>
            <span className="text-sm leading-snug text-fg-2">{VERDICT[r.c.kind].label}</span>
            <Link href={lessonHref("co-ban", VERDICT[r.c.kind].lesson.id)} className="mt-auto pt-1 text-sm text-muted underline decoration-dotted underline-offset-[3px] hover:text-fg">
              Bài {VERDICT[r.c.kind].lesson.id.replace("-", ".")}
            </Link>
          </li>
        ))}
      </ol>

      <section aria-labelledby="redflag-habit" className="game-card flex flex-col gap-3 rounded-2xl p-4 sm:p-6">
        <h2 id="redflag-habit" className="m-0 text-xl font-bold text-fg">Bạn hay nhìn vào đâu</h2>
        {habit.rows.map((h) => (
          <div key={h.title} className="grid grid-cols-[112px_minmax(0,1fr)_56px] items-center gap-3 text-[15px] sm:grid-cols-[160px_minmax(0,1fr)_64px]">
            <span className="text-fg-2">{h.title}</span>
            <span aria-hidden className="block h-3.5 rounded bg-sunken"><span className="block h-full min-w-0.5 rounded bg-game-redflag" style={{ width: `${h.share * 100}%` }} /></span>
            <b className="text-right whitespace-nowrap text-fg tabular-nums">{h.count} dòng</b>
          </div>
        ))}
        <p className="m-0 text-base text-fg">{habit.tip}</p>
      </section>
    </div>
  );
}
