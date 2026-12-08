"use client";

// Thanh trạng thái của Tín Hiệu Vĩ Mô (#103): tên trò, điểm của ván, đồng hồ Combo Streak (hệ số và 5 vạch, nảy khi chuỗi
// tăng), số dư ví Hạt Mầm chung (Skeleton khi chưa tải), đồng hồ vòng 45 giây (đỏ ở 10 giây cuối) và nút tạm dừng; dưới
// cùng là 5 ô vòng: xanh đúng, đỏ sai hoặc hết giờ, viền màu chủ đề ở vòng đang chơi.
import { Flame, Pause, Play, Radio, Target, Wallet } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtInt } from "@/lib/format";
import { COMBO, ROUNDS, WARN_SECONDS, comboOf, fmtCombo, type RoundResult } from "@/lib/games/macroSignal";

export function SignalHud({ walletBalance, points, streak, index, results, remainingMs, totalMs, timerState, paused, canPause, onPause }: {
  /** null khi ví chưa tải */
  walletBalance: number | null;
  points: number; streak: number; index: number; results: RoundResult[];
  remainingMs: number; totalMs: number; timerState: "running" | "stopped"; paused: boolean; canPause: boolean; onPause: () => void;
}) {
  // Hệ số áp cho câu đúng kế tiếp
  const nextMult = comboOf(streak + 1);
  return (
    <section aria-label="Trạng thái ván chơi" className="game-card relative overflow-hidden rounded-2xl">
      <div className="relative flex flex-wrap items-center gap-x-6 gap-y-2.5 px-3 py-2.5 sm:px-5 sm:py-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="hidden size-10 shrink-0 place-items-center rounded-lg border border-game-signal/40 bg-game-signal/10 text-game-signal sm:grid">
            <Radio className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h1 className="m-0 text-[15px] leading-tight font-bold text-fg">Tín Hiệu Vĩ Mô</h1>
            <p className="m-0 truncate text-[13px] text-fg-2">Sóng Ngành Nào Lên?</p>
          </div>
        </div>

        <div className="order-3 grid w-full grid-cols-2 gap-2 rounded-lg bg-sunken/70 px-2.5 py-2 sm:order-none sm:flex sm:w-auto sm:items-center sm:gap-6 sm:bg-transparent sm:p-0">
          <Stat icon={Target} tone="bg-game-signal/15 text-game-signal" label="Điểm">
            <motion.span key={points} initial={{ scale: 1.25 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 380, damping: 14 }} className="inline-block origin-left">
              {fmtInt(points)}
            </motion.span>
          </Stat>
          <ComboMeter streak={streak} nextMult={nextMult} />
          <Stat icon={Wallet} tone="bg-medal-gold/15 text-medal-gold" label="Ví Hạt Mầm">
            {walletBalance == null ? <Skeleton className="my-1 h-4 w-12" /> : fmtInt(walletBalance)}
          </Stat>
          <TimerRing remainingMs={remainingMs} totalMs={totalMs} state={paused ? "paused" : timerState} />
        </div>

        <button type="button" onClick={onPause} disabled={!canPause} aria-pressed={paused}
          aria-label={paused ? "Tiếp tục (phím P)" : "Tạm dừng (phím P)"} title={paused ? "Tiếp tục (phím P)" : "Tạm dừng (phím P)"}
          className={cx("grid size-11 cursor-pointer place-items-center rounded-lg border border-line bg-raised text-fg-2 transition-colors",
            "hover:enabled:border-line-strong hover:enabled:text-fg disabled:cursor-not-allowed disabled:opacity-40", paused && "border-game-signal text-game-signal")}>
          {paused ? <Play className="size-[18px]" aria-hidden /> : <Pause className="size-[18px]" aria-hidden />}
        </button>
      </div>
      <ol aria-label={`Tiến độ ${ROUNDS} vòng`} className="m-0 grid list-none grid-cols-5 gap-1 border-t border-line px-3 py-2 sm:px-5">
        {Array.from({ length: ROUNDS }, (_, i) => {
          const r = results[i];
          const now = i === index && !r;
          return (
            <li key={i} className={cx("flex h-6 items-center justify-center rounded-md text-[11px] font-bold tabular-nums",
              r ? (r.correct ? "bg-pos-soft text-pos" : "bg-neg-soft text-neg") : now ? "bg-game-signal/15 text-game-signal ring-1 ring-game-signal" : "bg-sunken text-faint")}
              aria-label={`Vòng ${i + 1}: ${r ? (r.correct ? "đúng" : r.choice ? "chưa đúng" : "hết giờ") : now ? "đang chơi" : "chưa tới"}`}>
              Vòng {i + 1}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Combo Streak: lửa sáng lên theo chuỗi, 5 vạch, hệ số của câu đúng kế tiếp; chuỗi tăng thì nảy. */
function ComboMeter({ streak, nextMult }: { streak: number; nextMult: number }) {
  const on = streak > 0;
  return (
    <div className="flex items-center gap-1.5 sm:gap-2" aria-label={`Combo ${fmtInt(streak)} câu đúng liên tiếp, câu đúng kế tiếp nhân ${fmtCombo(nextMult)}`}>
      <span className={cx("grid size-7 shrink-0 place-items-center rounded-full sm:size-8", on ? "bg-game-signal/20 text-game-signal" : "bg-raised text-faint")}>
        <Flame className={cx("size-4", on && "motion-safe:animate-flame")} aria-hidden />
      </span>
      <div className="min-w-0 leading-tight">
        <p className="m-0 flex items-center gap-1.5 font-mono text-[15px] font-bold text-fg tabular-nums">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={nextMult} initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }}
              transition={{ type: "spring", stiffness: 500, damping: 18 }} className={cx("inline-block", on && "text-game-signal")}>
              {fmtCombo(nextMult)}
            </motion.span>
          </AnimatePresence>
          <span aria-hidden className="inline-flex items-end gap-0.5">
            {COMBO.map((_, i) => (
              <span key={i} className={cx("w-1 rounded-sm transition-colors duration-300", i < streak ? "bg-game-signal" : "bg-line-strong")} style={{ height: 5 + i * 2 }} />
            ))}
          </span>
        </p>
        <p className="m-0 text-xs whitespace-nowrap text-muted">Combo Streak</p>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, tone, label, children }: { icon: typeof Target; tone: string; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-1.5 sm:gap-2">
      <span className={cx("grid size-7 shrink-0 place-items-center rounded-full sm:size-8", tone)}><Icon className="size-4" aria-hidden /></span>
      <div className="min-w-0 leading-tight">
        <p className="m-0 font-mono text-[15px] font-bold text-fg tabular-nums">{children}</p>
        <p className="m-0 text-xs whitespace-nowrap text-muted">{label}</p>
      </div>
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
          <circle cx="20" cy="20" r={RING_R} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"
            strokeDasharray={RING_C} strokeDashoffset={RING_C * (1 - frac)} className="transition-[stroke-dashoffset] duration-100 ease-linear" />
        </svg>
        <span className="relative font-mono text-xs font-bold tabular-nums">{seconds}</span>
      </span>
      <p className="m-0 hidden text-xs leading-tight text-muted sm:block">{state === "paused" ? "Tạm dừng" : state === "stopped" ? "Đã chốt" : "giây"}</p>
    </div>
  );
}
