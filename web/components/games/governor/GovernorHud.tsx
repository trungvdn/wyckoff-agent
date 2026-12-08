"use client";

// Thanh trạng thái của Thống Đốc Ngân Hàng (#103): tên trò và kịch bản, lãi suất điều hành hiện tại, số dư ví Hạt Mầm chung
// (Skeleton khi chưa tải), Hạt Mầm của nhiệm kỳ này, đồng hồ vòng 45 giây (đỏ ở 10 giây cuối) và nút tạm dừng; dưới cùng
// là 6 ô quý: xanh quý an toàn, đỏ quý ra khỏi vùng, viền màu chủ đề ở quý đang điều hành.
import { Landmark, Pause, Play, Sprout, Wallet } from "lucide-react";
import { motion } from "framer-motion";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtInt } from "@/lib/format";
import { QUARTERS, WARN_SECONDS, fmtRateValue, type QuarterResult } from "@/lib/games/governor";

export function GovernorHud({ runName, rateName, rate, walletBalance, seeds, index, results, remainingMs, totalMs, timerState, paused, canPause, onPause }: {
  runName: string; rateName: string; rate: number;
  /** null khi ví chưa tải */
  walletBalance: number | null;
  seeds: number; index: number; results: QuarterResult[];
  remainingMs: number; totalMs: number; timerState: "running" | "stopped"; paused: boolean; canPause: boolean; onPause: () => void;
}) {
  return (
    <section aria-label="Trạng thái nhiệm kỳ" className="game-card relative overflow-hidden rounded-2xl">
      <div className="relative flex flex-wrap items-center gap-x-6 gap-y-2.5 px-3 py-2.5 sm:px-5 sm:py-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="hidden size-10 shrink-0 place-items-center rounded-lg border border-game-governor/40 bg-game-governor/10 text-game-governor sm:grid">
            <Landmark className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h1 className="m-0 text-[15px] leading-tight font-bold text-fg">Thống Đốc Ngân Hàng</h1>
            <p className="m-0 truncate text-[13px] text-fg-2">{runName}</p>
          </div>
        </div>

        <div className="order-3 grid w-full grid-cols-2 gap-2 rounded-lg bg-sunken/70 px-2.5 py-2 sm:order-none sm:flex sm:w-auto sm:items-center sm:gap-6 sm:bg-transparent sm:p-0">
          <Stat icon={Landmark} tone="bg-game-governor/15 text-game-governor" label={rateName}>
            <motion.span key={rate} initial={{ scale: 1.25 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 380, damping: 14 }} className="inline-block origin-left">
              {fmtRateValue(rate)}
            </motion.span>
          </Stat>
          <Stat icon={Wallet} tone="bg-medal-gold/15 text-medal-gold" label="Ví Hạt Mầm">
            {walletBalance == null ? <Skeleton className="my-1 h-4 w-12" /> : fmtInt(walletBalance)}
          </Stat>
          <Stat icon={Sprout} tone="bg-pos-soft text-pos" label="Nhiệm kỳ này">+{fmtInt(seeds)}</Stat>
          <TimerRing remainingMs={remainingMs} totalMs={totalMs} state={paused ? "paused" : timerState} />
        </div>

        <button type="button" onClick={onPause} disabled={!canPause} aria-pressed={paused}
          aria-label={paused ? "Tiếp tục (phím P)" : "Tạm dừng (phím P)"} title={paused ? "Tiếp tục (phím P)" : "Tạm dừng (phím P)"}
          className={cx("grid size-10 cursor-pointer place-items-center rounded-lg border border-line bg-raised text-fg-2 transition-colors",
            "hover:enabled:border-line-strong hover:enabled:text-fg disabled:cursor-not-allowed disabled:opacity-40", paused && "border-game-governor text-game-governor")}>
          {paused ? <Play className="size-[18px]" aria-hidden /> : <Pause className="size-[18px]" aria-hidden />}
        </button>
      </div>
      <ol aria-label="Tiến độ 6 quý" className="m-0 grid list-none grid-cols-6 gap-1 border-t border-line px-3 py-2 sm:px-5">
        {Array.from({ length: QUARTERS }, (_, i) => {
          const r = results[i];
          const current = i === index && !r;
          return (
            <li key={i} className={cx("flex h-6 items-center justify-center rounded-md text-[11px] font-bold tabular-nums",
              r ? (r.safe ? "bg-pos-soft text-pos" : "bg-neg-soft text-neg") : current ? "bg-game-governor/15 text-game-governor ring-1 ring-game-governor" : "bg-sunken text-faint")}
              aria-label={`Quý ${i + 1}: ${r ? (r.safe ? "an toàn" : "ra khỏi vùng an toàn") : current ? "đang điều hành" : "chưa tới"}`}>
              Q{i + 1}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Stat({ icon: Icon, tone, label, children }: { icon: typeof Landmark; tone: string; label: string; children: React.ReactNode }) {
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
