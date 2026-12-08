"use client";

// Thanh điều tra của Thám Tử Báo Cáo Tài Chính (#103): cấp bậc theo số vụ đã phá, Hạt Mầm của lượt, đồng hồ 45 giây có
// thanh năng lượng (hổ phách từ 10 giây, đỏ từ 5 giây, đập nhịp nhẹ), nút tạm dừng và 5 thẻ hồ sơ mật sáng đèn theo kết
// quả. Nút quay lại Sảnh Gieo Hạt do app/tro-choi/layout.tsx đặt ngay trên.
import { BadgeCheck, Check, FileSearch, Folder, FolderOpen, Pause, Play, Sprout, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { ROUNDS, WARN_SECONDS, rankOf, type CaseResult } from "@/lib/games/redflag";

/** `id` ô Hạt Mầm của lượt: điểm đến của hạt bay khi phá án. */
export const SCORE_TARGET_ID = "redflag-score-target";
const DANGER_SECONDS = 5;

/** Màu đồng hồ theo số giây còn lại. */
export const timerTone = (seconds: number) =>
  seconds <= DANGER_SECONDS ? "text-neg" : seconds <= WARN_SECONDS ? "text-notice-warn" : "text-pos";

export function RedFlagHud({ score, wallet, index, results, remainingMs, totalMs, timerState, paused, canPause, onPause }: {
  score: number;
  /** Số dư ví Hạt Mầm chung, null khi chưa tải */
  wallet: number | null;
  /** Vụ đang mở (0-based) */
  index: number;
  results: CaseResult[];
  remainingMs: number;
  totalMs: number;
  timerState: "running" | "stopped";
  paused: boolean;
  canPause: boolean;
  onPause: () => void;
}) {
  const rank = rankOf(results.filter((r) => r.correct).length);
  const seconds = Math.ceil(remainingMs / 1000);
  const frac = Math.max(0, Math.min(1, remainingMs / totalMs));
  const running = timerState === "running" && !paused;
  const tone = running ? timerTone(seconds) : "text-faint";
  return (
    <section aria-label="Trạng thái điều tra" className="game-card-hi relative overflow-hidden rounded-xl">
      <div aria-hidden className="pointer-events-none absolute -top-24 -left-16 size-64 rounded-full bg-game-redflag/10 blur-3xl" />
      <div className="relative flex flex-wrap items-center gap-x-5 gap-y-2.5 px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="hidden size-10 shrink-0 place-items-center rounded-lg border border-game-redflag/40 bg-game-redflag/10 text-game-redflag sm:grid">
            <FileSearch className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h1 className="m-0 text-[15px] leading-tight font-bold text-fg">Thám Tử Báo Cáo Tài Chính</h1>
            <p className="m-0 flex items-center gap-1 text-[13px] text-fg-2" title={rank.hint}>
              <BadgeCheck className="size-3.5 shrink-0 text-game-accent" aria-hidden />{rank.title}
            </p>
          </div>
        </div>

        <div className="order-3 grid w-full grid-cols-2 gap-2 @xl:order-none @xl:flex @xl:w-auto @xl:items-center @xl:gap-5">
          <ScoreStat score={score} wallet={wallet} />
          <div role="timer" aria-label={paused ? `Tạm dừng, còn ${seconds} giây` : `Còn ${seconds} giây`}
            className={cx("flex min-w-0 items-center gap-2.5 @xl:w-52", tone)}>
            <span className={cx("grid min-w-14 shrink-0 place-items-center rounded-lg border border-current bg-sunken px-2 py-1 font-mono text-xl font-black tabular-nums",
              running && seconds <= WARN_SECONDS && "motion-safe:animate-game-heartbeat")}>
              {seconds}s
            </span>
            <span className="min-w-0 flex-1">
              <span aria-hidden className="block h-2 overflow-hidden rounded-full bg-sunken">
                <span className="block h-full origin-left rounded-full bg-current transition-transform duration-100 ease-linear" style={{ transform: `scaleX(${frac})` }} />
              </span>
              <span className="mt-1 block text-xs whitespace-nowrap text-muted">
                {paused ? "Tạm dừng" : timerState === "stopped" ? "Đã kết luận" : seconds <= WARN_SECONDS ? "Sắp hết giờ" : "Giờ phá án"}
              </span>
            </span>
          </div>
        </div>

        <button
          type="button" onClick={onPause} disabled={!canPause} aria-pressed={paused}
          aria-label={paused ? "Tiếp tục (phím P)" : "Tạm dừng (phím P)"} title={paused ? "Tiếp tục (phím P)" : "Tạm dừng (phím P)"}
          className={cx(
            "grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg border border-line bg-raised text-fg-2 transition-colors",
            "hover:enabled:border-line-strong hover:enabled:text-fg disabled:cursor-not-allowed disabled:opacity-40",
            paused && "border-game-accent text-game-accent",
          )}
        >
          {paused ? <Play className="size-[18px]" aria-hidden /> : <Pause className="size-[18px]" aria-hidden />}
        </button>
      </div>
      <CaseTrack index={index} results={results} />
    </section>
  );
}

function ScoreStat({ score, wallet }: { score: number; wallet: number | null }) {
  const prev = useRef(score);
  const [gain, setGain] = useState<{ key: number; value: number } | null>(null);
  useEffect(() => {
    const diff = score - prev.current;
    prev.current = score;
    if (diff <= 0) return;
    const show = window.setTimeout(() => setGain({ key: Date.now(), value: diff }), 0);
    const hide = window.setTimeout(() => setGain(null), 1200);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(hide);
    };
  }, [score]);
  return (
    <div id={SCORE_TARGET_ID} className="relative flex min-w-0 items-center gap-2" title="Hạt Mầm của lượt này, cộng vào ví khi xong 5 vụ">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-medal-gold/15 text-medal-gold"><Sprout className="size-[18px]" aria-hidden /></span>
      <div className="min-w-0 leading-tight">
        <p key={score} className={cx("m-0 font-mono text-lg font-bold text-fg tabular-nums", score > 0 && "animate-game-bump")}>{fmtInt(score)}</p>
        <p className="m-0 text-xs text-muted tabular-nums">{wallet == null ? "Hạt Mầm lượt này" : <>Ví: {fmtInt(wallet)}</>}</p>
      </div>
      {gain && (
        <span key={gain.key} aria-hidden className="pointer-events-none absolute -top-3 left-10 animate-game-float font-mono text-sm font-bold text-medal-gold tabular-nums">
          +{fmtInt(gain.value)}
        </span>
      )}
    </div>
  );
}

function CaseTrack({ index, results }: { index: number; results: CaseResult[] }) {
  return (
    <ol className="relative m-0 grid list-none grid-cols-5 gap-1.5 border-t border-line px-3 pt-3.5 pb-2.5 sm:gap-2 sm:px-4" aria-label="Năm hồ sơ của lượt">
      {Array.from({ length: ROUNDS }, (_, i) => {
        const r = results[i];
        const current = !r && i === index;
        const state = r ? (r.correct ? "Phá án thành công" : "Bỏ lọt rủi ro") : current ? "Đang điều tra" : "Chưa mở";
        const short = r ? (r.correct ? "Phá án" : "Bỏ lọt") : current ? "Đang soi" : "Niêm phong";
        const Icon = r ? (r.correct ? Check : X) : current ? FolderOpen : Folder;
        return (
          <li key={i} aria-label={`Vụ ${i + 1}: ${state}`} aria-current={current ? "step" : undefined}
            className={cx(
              "relative flex min-w-0 flex-col items-center gap-0.5 rounded-md rounded-tl-none border px-1 py-1 transition-colors duration-300 @xl:flex-row @xl:justify-center @xl:gap-1.5",
              "before:absolute before:-top-[6px] before:-left-px before:h-[6px] before:w-1/3 before:rounded-t before:border before:border-b-0 before:border-inherit before:bg-inherit before:content-['']",
              r?.correct ? "border-game-solved bg-game-solved/15 text-game-solved"
                : r ? "border-game-missed bg-game-missed/15 text-game-missed"
                  : current ? "border-game-redflag bg-game-redflag/12 text-game-redflag" : "border-line bg-sunken text-muted",
            )}>
            <Icon className="size-3.5 shrink-0" aria-hidden />
            <span className="text-xs font-bold whitespace-nowrap tabular-nums">Vụ {i + 1}</span>
            <span className="hidden truncate text-xs @3xl:inline">· {short}</span>
          </li>
        );
      })}
    </ol>
  );
}
