"use client";

// HUD của Bắt Nhịp Sóng Wyckoff (#103): tên thử thách và nút điều khiển, tiến độ 5 ván, chỉ số người chơi (Hạt Mầm,
// chuỗi thắng, đồng hồ). Mọi số lấy từ trạng thái thật của lượt chơi; điểm chỉ cộng sau khi tua xong để HUD không lộ
// đáp án trong lúc tua.
import { Check, ChartCandlestick, CircleHelp, Flame, Pause, Play, Sprout, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { POINTS_PER_WIN, ROUND_SECONDS, ROUNDS, WARN_SECONDS, type RoundResult } from "@/lib/games/replay";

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
  return (
    <section aria-label="Trạng thái lượt chơi" className={cx("relative overflow-hidden rounded-xl border border-line bg-surface", className)}>
      {/* Ánh sáng nền rất nhẹ ở góc trái: chiều sâu, không phủ chữ */}
      <div aria-hidden className="pointer-events-none absolute -top-24 -left-16 size-64 rounded-full bg-pos/10 blur-3xl" />
      <div className="relative flex flex-wrap items-center gap-x-6 gap-y-2.5 px-3 py-2.5 sm:px-5 sm:py-3 lg:gap-x-3 lg:px-4 lg:py-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="hidden size-10 shrink-0 place-items-center rounded-lg border border-pos-dim bg-pos-soft text-pos sm:grid">
            <ChartCandlestick className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h1 className="m-0 text-[15px] leading-tight font-bold text-fg">Bắt Nhịp Sóng Wyckoff</h1>
            <p className="m-0 text-[13px] text-fg-2">
              Ván <span className="font-semibold text-fg tabular-nums">{Math.min(index + 1, ROUNDS)}/{ROUNDS}</span>
              <span className="hidden sm:inline"> · Chart Replay</span>
            </p>
          </div>
        </div>

        {/* Điện thoại: ba chỉ số chia đều một hàng riêng dưới tên; màn rộng: nằm cùng hàng */}
        <div className="order-3 grid w-full grid-cols-3 gap-2 rounded-lg bg-sunken/70 px-2.5 py-2 sm:order-none sm:flex sm:w-auto sm:items-center sm:gap-6 sm:bg-transparent sm:p-0 lg:order-3 lg:grid lg:w-full lg:grid-cols-3 lg:gap-2 lg:rounded-lg lg:bg-sunken/70 lg:px-2.5 lg:py-2">
          <ScoreStat score={score} />
          <StreakStat streak={streak} />
          <TimerRing remainingMs={remainingMs} state={paused ? "paused" : timerState} />
        </div>

        <div className="flex items-center gap-1.5">
          <IconButton label="Hướng dẫn (phím H)" onClick={onGuide}><CircleHelp className="size-[18px]" aria-hidden /></IconButton>
          <IconButton label={paused ? "Tiếp tục (phím P)" : "Tạm dừng (phím P)"} onClick={onPause} disabled={!canPause} pressed={paused}>
            {paused ? <Play className="size-[18px]" aria-hidden /> : <Pause className="size-[18px]" aria-hidden />}
          </IconButton>
        </div>
      </div>
      <RoundTrack index={index} results={results} />
    </section>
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
        "grid size-10 cursor-pointer place-items-center rounded-lg border border-line bg-raised text-fg-2 transition-colors duration-150",
        "hover:enabled:border-line-strong hover:enabled:text-fg disabled:cursor-not-allowed disabled:opacity-40",
        pressed && "border-game-accent text-game-accent",
      )}
    >
      {children}
    </button>
  );
}

function ScoreStat({ score }: { score: number }) {
  // "+10" bay lên mỗi lần điểm tăng; tự gỡ sau khi chạy xong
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
    <div className="relative flex items-center gap-1.5 sm:gap-2" title="Hạt Mầm: điểm của trò chơi">
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-medal-gold/15 text-medal-gold sm:size-8"><Sprout className="size-4" aria-hidden /></span>
      <div className="leading-tight">
        <p key={score} className={cx("m-0 font-mono text-lg font-bold tabular-nums text-fg", score > 0 && "animate-game-bump")}>{fmtInt(score)}</p>
        <p className="m-0 text-xs whitespace-nowrap text-muted">Hạt Mầm</p>
      </div>
      {gain && (
        <span key={gain.key} aria-hidden className="pointer-events-none absolute -top-3 left-9 animate-game-float font-mono text-sm font-bold text-medal-gold">
          +{fmtInt(gain.value)}
        </span>
      )}
    </div>
  );
}

function StreakStat({ streak }: { streak: number }) {
  const hot = streak > 0;
  return (
    <div className="flex items-center gap-1.5 sm:gap-2" title="Chuỗi thắng liên tiếp">
      <span className={cx("grid size-7 shrink-0 place-items-center rounded-full sm:size-8", hot ? "bg-event/15 text-event" : "bg-raised text-faint")}>
        <Flame key={streak} className={cx("size-4", hot && "animate-game-bump fill-current")} aria-hidden />
      </span>
      <div className="leading-tight">
        <p className={cx("m-0 font-mono text-lg font-bold tabular-nums", hot ? "text-event" : "text-fg")}>{fmtInt(streak)}</p>
        <p className="m-0 text-xs whitespace-nowrap text-muted">Chuỗi thắng</p>
      </div>
    </div>
  );
}

const RING_R = 17;
const RING_C = 2 * Math.PI * RING_R;

/** Đồng hồ vòng tròn: xanh ngọc khi còn thời gian, đỏ ở 5 giây cuối, xám khi dừng. */
function TimerRing({ remainingMs, state }: { remainingMs: number; state: "running" | "stopped" | "paused" }) {
  const seconds = Math.ceil(remainingMs / 1000);
  const frac = Math.max(0, Math.min(1, remainingMs / (ROUND_SECONDS * 1000)));
  const warn = state === "running" && seconds <= WARN_SECONDS;
  const tone = state !== "running" ? "text-faint" : warn ? "text-neg" : "text-pos";
  return (
    <div className="flex items-center gap-1.5 sm:gap-2" role="timer" aria-label={state === "paused" ? `Tạm dừng, còn ${seconds} giây` : `Còn ${seconds} giây`}>
      <span className={cx("relative grid size-10 place-items-center", tone, warn && "animate-game-bump")} key={warn ? seconds : "calm"}>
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
      <p className="m-0 text-xs leading-tight whitespace-nowrap text-muted">{state === "paused" ? "Tạm dừng" : state === "stopped" ? "Đã chốt" : "giây"}</p>
    </div>
  );
}

/** Tiến độ 5 ván: ván đã công bố (đúng, sai), ván đang chơi, ván chưa tới; vạch dưới chạy theo số ván đã xong. */
function RoundTrack({ index, results }: { index: number; results: RoundResult[] }) {
  const done = results.length;
  return (
    <div className="relative border-t border-line px-3 pt-2.5 pb-3 sm:px-5 lg:px-4 lg:pt-2 lg:pb-2.5">
      <div className="mb-2 flex items-center justify-between text-xs text-muted">
        <span className="hidden sm:inline">Tiến độ thử thách</span>
        <span className="tabular-nums">Đã xong {done}/{ROUNDS} · còn {ROUNDS - done} ván<span className="hidden sm:inline"> · tối đa +{fmtInt(POINTS_PER_WIN * ROUNDS)} Hạt Mầm</span></span>
      </div>
      <ol className="m-0 grid list-none grid-cols-5 gap-1.5 p-0" aria-label="Các ván">
        {Array.from({ length: ROUNDS }, (_, i) => {
          const r = results[i];
          const current = !r && i === index;
          const state = r ? (r.correct ? "Đúng" : "Chưa đúng") : current ? "Đang chơi" : "Chưa tới";
          return (
            <li key={i} aria-label={`Ván ${i + 1}: ${state}`} aria-current={current ? "step" : undefined} className="flex flex-col gap-1">
              <span className={cx(
                "h-1.5 overflow-hidden rounded-full transition-colors duration-300",
                r ? (r.correct ? "bg-pos" : "bg-neg") : current ? "bg-game-accent/30" : "bg-line",
              )}>
                {current && <span className="block h-full w-1/2 animate-game-rise rounded-full bg-game-accent" />}
              </span>
              <span className={cx("flex items-center gap-1 text-xs tabular-nums", current ? "font-semibold text-fg" : "text-muted")}>
                {r && (r.correct ? <Check className="size-3 text-pos" aria-hidden /> : <X className="size-3 text-neg" aria-hidden />)}
                <span className="hidden sm:inline">Ván </span>{i + 1}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
