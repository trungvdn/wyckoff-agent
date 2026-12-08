"use client";

// Thanh trạng thái của Cân Định Giá (#103), cùng kiểu HUD Thám Tử Báo Cáo Tài Chính: tên trò, Doanh nghiệp N/5, số dư Ví
// Hạt Mầm chung (kho `useSeedWallet`) kèm Hạt Mầm của lượt này, đồng hồ vòng 60 giây (đỏ ở 10 giây cuối, xám khi tạm dừng
// hoặc đã chốt), nút tạm dừng và tiến độ 5 doanh nghiệp.
import { Check, Flame, Pause, Play, Scale, Sprout, Wallet, X } from "lucide-react";
import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { ROUNDS, WARN_SECONDS, type CaseResult } from "@/lib/games/valuation";

export function ValuationHud({ walletBalance, score, index, results, streak, remainingMs, totalMs, timerState, paused, canPause, onPause }: {
  /** Số dư ví chung (null khi chưa tải) */
  walletBalance: number | null;
  /** Hạt Mầm của lượt này, chưa vào ví tới khi xong lượt */
  score: number;
  index: number;
  results: CaseResult[];
  /** Số câu đúng liên tiếp (Combo) */
  streak: number;
  remainingMs: number;
  totalMs: number;
  timerState: "running" | "stopped";
  paused: boolean;
  canPause: boolean;
  onPause: () => void;
}) {
  return (
    <section aria-label="Trạng thái lượt định giá" className="relative overflow-hidden rounded-xl border border-line bg-surface">
      <div aria-hidden className="pointer-events-none absolute -top-24 -left-16 size-64 rounded-full bg-verdict-fair/8 blur-3xl" />
      <div className="relative flex flex-wrap items-center gap-x-6 gap-y-2.5 px-3 py-2.5 sm:px-5 sm:py-3 lg:py-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="hidden size-10 shrink-0 place-items-center rounded-lg border border-verdict-fair/40 bg-verdict-fair/10 text-verdict-fair sm:grid">
            <Scale className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h1 className="m-0 text-[15px] leading-tight font-bold text-fg">Cân Định Giá: Đắt Hay Rẻ?</h1>
            <p className="m-0 text-[13px] text-fg-2">
              Doanh nghiệp <span className="font-semibold text-fg tabular-nums">{Math.min(index + 1, ROUNDS)}/{ROUNDS}</span>
              <span className="hidden lg:inline"> · đúng <span className="font-semibold text-fg tabular-nums">{results.filter((r) => r.correct).length}</span></span>
            </p>
          </div>
        </div>

        <div className="order-3 grid w-full grid-cols-2 gap-2 rounded-lg bg-sunken/70 px-2.5 py-2 sm:order-none sm:flex sm:w-auto sm:items-center sm:gap-6 sm:bg-transparent sm:p-0">
          <div className="flex items-center gap-1.5 sm:gap-2" title="Ví Hạt Mầm chung của Sảnh Gieo Hạt">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-medal-gold/15 text-medal-gold sm:size-8"><Wallet className="size-4" aria-hidden /></span>
            <div className="min-w-0 leading-tight">
              <p className="m-0 font-mono text-[15px] font-bold text-fg tabular-nums">{walletBalance == null ? "—" : fmtInt(walletBalance)}</p>
              <p className="m-0 text-xs whitespace-nowrap text-muted">Ví Hạt Mầm</p>
            </div>
          </div>
          <RunScore score={score} />
          <Combo streak={streak} />
          <TimerRing remainingMs={remainingMs} totalMs={totalMs} state={paused ? "paused" : timerState} />
        </div>

        <button
          type="button" onClick={onPause} disabled={!canPause} aria-pressed={paused}
          aria-label={paused ? "Tiếp tục (phím P)" : "Tạm dừng (phím P)"} title={paused ? "Tiếp tục (phím P)" : "Tạm dừng (phím P)"}
          className={cx(
            "grid size-10 cursor-pointer place-items-center rounded-lg border border-line bg-raised text-fg-2 transition-colors",
            "hover:enabled:border-line-strong hover:enabled:text-fg disabled:cursor-not-allowed disabled:opacity-40",
            paused && "border-game-accent text-game-accent",
          )}
        >
          {paused ? <Play className="size-[18px]" aria-hidden /> : <Pause className="size-[18px]" aria-hidden />}
        </button>
      </div>
      <Track index={index} results={results} />
    </section>
  );
}

function Combo({ streak }: { streak: number }) {
  const hot = streak >= 2;
  return (
    <div className="flex items-center gap-1.5 sm:gap-2" title="Số doanh nghiệp đúng liên tiếp">
      <span className={cx("grid size-7 shrink-0 place-items-center rounded-full sm:size-8", hot ? "bg-verdict-rich/15 text-verdict-rich" : "bg-raised text-faint")}>
        <Flame className="size-4" aria-hidden />
      </span>
      <div className="leading-tight">
        <motion.p key={streak} initial={{ scale: 1.35 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 420, damping: 16 }}
          className={cx("m-0 origin-left font-mono text-lg font-bold tabular-nums", hot ? "text-verdict-rich" : "text-fg")}>x{streak}</motion.p>
        <p className="m-0 text-xs whitespace-nowrap text-muted">Combo</p>
      </div>
    </div>
  );
}

function RunScore({ score }: { score: number }) {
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
    <div className="relative flex items-center gap-1.5 sm:gap-2" title="Hạt Mầm của lượt này, cộng vào ví khi xong 5 doanh nghiệp">
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-verdict-cheap/15 text-verdict-cheap sm:size-8"><Sprout className="size-4" aria-hidden /></span>
      <div className="leading-tight">
        <p key={score} className={cx("m-0 font-mono text-lg font-bold tabular-nums text-fg", score > 0 && "animate-game-bump")}>+{fmtInt(score)}</p>
        <p className="m-0 text-xs whitespace-nowrap text-muted">Lượt này</p>
      </div>
      {gain && (
        <span key={gain.key} aria-hidden className="pointer-events-none absolute -top-3 left-9 animate-game-float font-mono text-sm font-bold text-medal-gold">
          +{fmtInt(gain.value)}
        </span>
      )}
    </div>
  );
}

const RING_R = 17;
const RING_C = 2 * Math.PI * RING_R;

function TimerRing({ remainingMs, totalMs, state }: { remainingMs: number; totalMs: number; state: "running" | "stopped" | "paused" }) {
  const seconds = Math.ceil(remainingMs / 1000);
  const frac = Math.max(0, Math.min(1, remainingMs / totalMs));
  const warn = state === "running" && seconds <= WARN_SECONDS;
  const tone = state !== "running" ? "text-faint" : warn ? "text-neg" : "text-pos";
  return (
    <div className="flex items-center gap-1.5 sm:gap-2" role="timer" aria-label={state === "paused" ? `Tạm dừng, còn ${seconds} giây` : `Còn ${seconds} giây`}>
      <span className={cx("relative grid size-10 place-items-center", tone, warn && "motion-safe:animate-pulse")}>
        <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90" aria-hidden>
          <circle cx="20" cy="20" r={RING_R} fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="3" />
          <circle
            cx="20" cy="20" r={RING_R} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"
            strokeDasharray={RING_C} strokeDashoffset={RING_C * (1 - frac)}
            className="transition-[stroke-dashoffset] duration-100 ease-linear"
          />
        </svg>
        <span className="font-mono text-[13px] font-bold tabular-nums">{seconds}</span>
      </span>
      <p className="m-0 text-xs leading-tight whitespace-nowrap text-muted">{state === "paused" ? "Tạm dừng" : state === "stopped" ? "Đã chốt" : "giây/câu"}</p>
    </div>
  );
}

function Track({ index, results }: { index: number; results: CaseResult[] }) {
  return (
    <div className="border-t border-line px-3 pt-2.5 pb-3 sm:px-5 lg:pt-2 lg:pb-2">
      {/* Màn rộng bỏ dòng chữ này (số câu đúng đã ở cạnh "Doanh nghiệp N/5") để màn chơi gọn trong một màn hình */}
      <div className="mb-2 flex items-center justify-between text-xs text-muted lg:hidden">
        <span className="hidden sm:inline">Tiến độ định giá</span>
        <span className="tabular-nums">Đã cân {results.length}/{ROUNDS} doanh nghiệp · đúng {results.filter((r) => r.correct).length}</span>
      </div>
      <ol className="m-0 grid list-none grid-cols-5 gap-1.5 p-0" aria-label="Các doanh nghiệp">
        {Array.from({ length: ROUNDS }, (_, i) => {
          const r = results[i];
          const current = !r && i === index;
          const state = r ? (r.correct ? "Đúng" : "Sai") : current ? "Đang cân" : "Chưa mở";
          return (
            <li key={i} aria-label={`Doanh nghiệp ${i + 1}: ${state}`} aria-current={current ? "step" : undefined} className="flex flex-col gap-1">
              <span className={cx("h-1.5 rounded-full transition-colors duration-300", r ? (r.correct ? "bg-pos" : "bg-neg") : current ? "bg-verdict-fair/70" : "bg-line")} />
              <span className={cx("flex items-center gap-1 text-xs tabular-nums", current ? "font-semibold text-fg" : "text-muted")}>
                {r && (r.correct ? <Check className="size-3 text-pos" aria-hidden /> : <X className="size-3 text-neg" aria-hidden />)}
                <span className="hidden sm:inline">DN </span>{i + 1}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
