"use client";

// Thanh Battle Bar của Bắt Nhịp Sóng Wyckoff (#103), nằm trên cùng, trải hết chiều ngang: ván đang chơi, 5 đoạn năng
// lượng (đoạn đang chơi vơi dần theo đồng hồ), chuỗi đúng liên tiếp phát sáng, Hạt Mầm của lượt cùng số dư ví chung,
// đồng hồ và nút điều khiển. Mọi số lấy từ trạng thái thật của lượt; điểm chỉ cộng sau khi tua xong để HUD không lộ đáp án.
import { motion } from "framer-motion";
import { ChartCandlestick, CircleHelp, Flame, Pause, Play, Sprout, Wallet } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { useSeedWallet } from "@/lib/games/arcade";
import { ROUND_SECONDS, ROUNDS, WARN_SECONDS, type RoundResult } from "@/lib/games/replay";

export function ReplayHud({ className, score, streak, index, results, remainingMs, timerState, paused, canPause, onPause, onGuide }: {
  className?: string;
  score: number;
  streak: number;
  /** Ván đang chơi (0-based) */
  index: number;
  /** Kết quả các ván đã công bố */
  results: RoundResult[];
  remainingMs: number;
  /** running: đang đếm; stopped: đã chọn hoặc hết giờ */
  timerState: "running" | "stopped";
  paused: boolean;
  canPause: boolean;
  onPause: () => void;
  onGuide: () => void;
}) {
  const timer = paused ? "paused" : timerState;
  return (
    <section aria-label="Trạng thái lượt chơi" className={cx("game-card relative overflow-hidden rounded-xl", className)}>
      <div aria-hidden className="pointer-events-none absolute -top-20 -left-10 size-52 rounded-full bg-game-replay/12 blur-3xl" />
      <div className="relative flex flex-wrap items-center gap-x-4 gap-y-2.5 px-3 py-2.5 sm:px-4">
        {/* Tên và ván: điện thoại cùng hàng với nút điều khiển */}
        <div className="flex min-w-0 flex-1 items-center gap-2.5 md:flex-none">
          <span className="hidden size-9 shrink-0 place-items-center rounded-lg border border-game-replay/40 bg-game-replay/12 text-game-replay sm:grid">
            <ChartCandlestick className="size-[18px]" aria-hidden />
          </span>
          <div className="min-w-0 leading-tight">
            <p className="m-0 truncate text-[14px] font-bold text-fg">Bắt Nhịp Sóng Wyckoff</p>
            <p className="m-0 text-xs text-fg-2">
              Ván <span className="font-mono font-semibold text-fg tabular-nums">{Math.min(index + 1, ROUNDS)}/{ROUNDS}</span>
            </p>
          </div>
        </div>

        <EnergyBar index={index} results={results} remainingMs={remainingMs} timer={timer} className="order-3 w-full md:order-none md:w-auto md:min-w-[200px] md:flex-1" />

        <div className="order-4 grid w-full grid-cols-3 items-center gap-2 md:order-none md:flex md:w-auto md:gap-4">
          <ComboChip streak={streak} />
          <WalletStat score={score} />
          <TimerRing remainingMs={remainingMs} state={timer} />
        </div>

        <div className="flex items-center gap-1.5">
          <IconButton label="Hướng dẫn (phím H)" onClick={onGuide}><CircleHelp className="size-[18px]" aria-hidden /></IconButton>
          <IconButton label={paused ? "Tiếp tục (phím P)" : "Tạm dừng (phím P)"} onClick={onPause} disabled={!canPause} pressed={paused}>
            {paused ? <Play className="size-[18px]" aria-hidden /> : <Pause className="size-[18px]" aria-hidden />}
          </IconButton>
        </div>
      </div>
    </section>
  );
}

/** 5 đoạn năng lượng: xanh khi đúng, đỏ khi chưa đúng, đoạn đang chơi vơi dần theo thời gian còn lại, đoạn chưa tới để trống. */
function EnergyBar({ index, results, remainingMs, timer, className }: {
  index: number; results: RoundResult[]; remainingMs: number; timer: "running" | "stopped" | "paused"; className?: string;
}) {
  const frac = Math.max(0, Math.min(1, remainingMs / (ROUND_SECONDS * 1000)));
  const warn = timer === "running" && Math.ceil(remainingMs / 1000) <= WARN_SECONDS;
  return (
    <ol aria-label={`Tiến độ: đã xong ${results.length}/${ROUNDS} ván`} className={cx("m-0 grid list-none grid-cols-5 gap-1 p-0", className)}>
      {Array.from({ length: ROUNDS }, (_, i) => {
        const r = results[i];
        const current = !r && i === index;
        const state = r ? (r.correct ? "Đúng" : "Chưa đúng") : current ? "Đang chơi" : "Chưa tới";
        return (
          <li
            key={i}
            aria-label={`Ván ${i + 1}: ${state}`}
            aria-current={current ? "step" : undefined}
            className={cx(
              "relative h-3 -skew-x-[18deg] overflow-hidden rounded-[3px] border transition-colors duration-300",
              r ? (r.correct ? "border-pos/60 bg-pos/25" : "border-neg/60 bg-neg/20") : current ? "border-game-accent/60 bg-game-accent/10" : "border-line bg-sunken",
            )}
          >
            {r && (
              <motion.span
                initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.35, ease: "easeOut" }}
                className={cx("absolute inset-0 origin-left", r.correct ? "bg-pos shadow-[0_0_10px_var(--color-pos)]" : "bg-neg/80")}
              />
            )}
            {current && (
              <span
                className={cx("absolute inset-y-0 left-0 transition-[width] duration-100 ease-linear", warn ? "bg-neg" : "bg-game-accent", timer === "running" && "shadow-[0_0_10px_var(--color-game-accent)]")}
                style={{ width: `${(timer === "stopped" ? 1 : frac) * 100}%` }}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Chuỗi đúng liên tiếp "Chuỗi 3x": từ 2 ván phát sáng vàng, ngọn lửa nảy mỗi lần tăng. Chỉ hiển thị, không nhân thưởng. */
function ComboChip({ streak }: { streak: number }) {
  const hot = streak >= 2;
  return (
    <div
      title="Chuỗi đúng liên tiếp"
      className={cx(
        "flex h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 transition-[box-shadow,border-color,background-color] duration-300",
        hot ? "border-medal-gold/60 bg-medal-gold/12 shadow-[0_0_16px_-4px_var(--color-medal-gold)]" : streak === 1 ? "border-event/40 bg-event/10" : "border-line bg-sunken",
      )}
    >
      <motion.span key={streak} initial={{ scale: streak > 0 ? 1.5 : 1 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 14 }}>
        <Flame className={cx("size-4", streak > 0 ? "fill-current text-medal-gold" : "text-faint")} aria-hidden />
      </motion.span>
      <span className={cx("text-xs font-semibold whitespace-nowrap", streak > 0 ? "text-medal-gold" : "text-muted")}>
        Chuỗi <span className="font-mono text-sm font-black tabular-nums">{fmtInt(streak)}x</span>
      </span>
    </div>
  );
}

/** Hạt Mầm của lượt (bay "+10" khi tăng) và số dư ví chung ở Sảnh Gieo Hạt (cộng khi kết thúc lượt). */
function WalletStat({ score }: { score: number }) {
  const wallet = useSeedWallet();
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
    <div className="relative flex h-9 items-center justify-center gap-2 rounded-lg border border-medal-gold/30 bg-medal-gold/8 px-2.5" title="Hạt Mầm của lượt này và số dư ví chung">
      <Sprout className="size-4 shrink-0 text-medal-gold" aria-hidden />
      <div className="leading-none">
        <p key={score} className={cx("m-0 font-mono text-[15px] font-bold tabular-nums text-fg", score > 0 && "animate-game-bump")}>{fmtInt(score)}</p>
        <p className="m-0 mt-0.5 hidden items-center gap-1 text-[11px] whitespace-nowrap text-muted sm:flex">
          <Wallet className="size-3" aria-hidden />
          Ví <span className="font-mono tabular-nums">{wallet ? fmtInt(wallet.balance) : "—"}</span>
        </p>
      </div>
      {gain && (
        <span key={gain.key} aria-hidden className="pointer-events-none absolute -top-3 right-1 animate-game-float font-mono text-sm font-bold text-medal-gold">
          +{fmtInt(gain.value)}
        </span>
      )}
    </div>
  );
}

function IconButton({ label, onClick, disabled, pressed, children }: {
  label: string; onClick: () => void; disabled?: boolean; pressed?: boolean; children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      className={cx(
        "grid size-9 cursor-pointer place-items-center rounded-lg border border-line bg-raised text-fg-2 transition-colors duration-150",
        "hover:enabled:border-line-strong hover:enabled:text-fg disabled:cursor-not-allowed disabled:opacity-40",
        pressed && "border-game-accent text-game-accent",
      )}
    >
      {children}
    </button>
  );
}

const RING_R = 15;
const RING_C = 2 * Math.PI * RING_R;

/** Đồng hồ vòng tròn: xanh ngọc khi còn thời gian, đỏ ở 5 giây cuối, xám khi dừng. */
function TimerRing({ remainingMs, state }: { remainingMs: number; state: "running" | "stopped" | "paused" }) {
  const seconds = Math.ceil(remainingMs / 1000);
  const frac = Math.max(0, Math.min(1, remainingMs / (ROUND_SECONDS * 1000)));
  const warn = state === "running" && seconds <= WARN_SECONDS;
  const tone = state !== "running" ? "text-faint" : warn ? "text-neg" : "text-pos";
  return (
    <div className="flex items-center justify-center gap-1.5" role="timer" aria-label={state === "paused" ? `Tạm dừng, còn ${seconds} giây` : `Còn ${seconds} giây`}>
      <span className={cx("relative grid size-9 place-items-center", tone, warn && "animate-game-bump")} key={warn ? seconds : "calm"}>
        <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90" aria-hidden>
          <circle cx="18" cy="18" r={RING_R} fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="3" />
          <circle
            cx="18" cy="18" r={RING_R} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"
            strokeDasharray={RING_C} strokeDashoffset={RING_C * (1 - frac)}
            className="transition-[stroke-dashoffset] duration-100 ease-linear"
          />
        </svg>
        <span className="font-mono text-[12px] font-bold tabular-nums">{seconds}</span>
      </span>
      <p className="m-0 text-xs leading-tight whitespace-nowrap text-muted">{state === "paused" ? "Tạm dừng" : state === "stopped" ? "Đã chốt" : "giây"}</p>
    </div>
  );
}
