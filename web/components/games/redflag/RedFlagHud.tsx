"use client";

// Thanh trên bàn điều tra (#103): năm vụ, đồng hồ, Hạt Mầm của lượt. Khung hẹp thì dính trên đầu cùng bảng đối chất.
import { Sprout } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { WARN_SECONDS, type CaseResult } from "@/lib/games/redflag";
import { CASE_SECONDS, ROUNDS } from "@/lib/games/redflagCases";

/** `id` ô Hạt Mầm của lượt: điểm đến của hạt bay khi phá án. */
export const SCORE_TARGET_ID = "redflag-score-target";

export function RedFlagHud({ score, index, results, remainingMs, running }: {
  score: number;
  index: number;
  results: CaseResult[];
  remainingMs: number;
  running: boolean;
}) {
  const seconds = Math.ceil(remainingMs / 1000);
  const low = running && seconds <= WARN_SECONDS;
  return (
    <section aria-label="Trạng thái điều tra" className="flex h-12 min-w-0 items-center gap-3 sm:gap-5">
      <ol aria-label="Năm vụ của lượt" className="m-0 flex flex-1 list-none gap-1 p-0 sm:gap-1.5">
        {Array.from({ length: ROUNDS }, (_, i) => {
          const r = results[i];
          return (
            <li key={i} aria-current={!r && i === index ? "step" : undefined} aria-label={`Vụ ${i + 1}${r ? (r.correct ? ", phá án" : ", bỏ lọt") : ""}`}
              className={cx("grid h-8 w-8 place-items-center rounded-md rounded-tr-xl text-[15px] font-bold tabular-nums transition-colors sm:w-11",
                r ? (r.correct ? "bg-game-solved text-bg" : "bg-game-missed text-bg") : i === index ? "bg-game-redflag text-on-redflag" : "bg-raised text-muted")}>{i + 1}</li>
          );
        })}
      </ol>
      <div role="timer" aria-label={`Còn ${seconds} giây`} className={cx("flex items-center gap-2.5 font-mono text-xl font-bold tabular-nums", low ? "text-neg" : "text-fg")}>
        <span aria-hidden className="block h-1.5 w-14 overflow-hidden rounded-full bg-raised sm:w-28">
          <span className={cx("block h-full origin-left rounded-full", low ? "bg-neg" : "bg-game-solved")} style={{ transform: `scaleX(${remainingMs / (CASE_SECONDS * 1000)})` }} />
        </span>
        <span className="min-w-[3ch] text-right">{seconds}s</span>
      </div>
      <div id={SCORE_TARGET_ID} title="Hạt Mầm của lượt này, cộng vào ví khi xong 5 vụ" className="flex items-center gap-1.5 font-mono text-lg font-bold text-fg tabular-nums">
        <Sprout className="size-5 text-pos" aria-hidden /><span className="sr-only">Hạt Mầm</span>
        <span key={score} className={cx("min-w-[2ch]", score > 0 && "animate-game-bump")}>{fmtInt(score)}</span>
      </div>
    </section>
  );
}
