"use client";

// Thanh trạng thái của Đấu Trường Nến Mù (#103), cùng kiểu HUD với Thám Tử Báo Cáo Tài Chính: ô icon, tên trò chơi và
// Phiên N/60; hai thẻ Bạn / đối thủ (% lãi lỗ, tài sản), đồng hồ vòng 60 giây (đỏ ở 10 giây cuối, xám khi tạm dừng),
// nút tạm dừng; dải dưới là thanh kéo co theo chênh lệch % lợi nhuận.
import { Pause, Play, Swords, User } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { pnlTone } from "@/components/paper/labels";
import { fmtCompactVnd, fmtMoney, fmtPct2, fmtSignedDec2 } from "@/lib/format";
import { round2, type DuelFoe } from "@/lib/games/duel";
import { foeIcon } from "./DuelLobby";

const WARN_SECONDS = 10;

/** Thanh kéo co: lệch 1 điểm % thì dịch 5% bề rộng, tối đa 45% về mỗi phía. */
const tugOf = (diff: number) => 50 + Math.max(-45, Math.min(45, diff * 5));

export function DuelHud({ foeInfo, me, foe, secondsLeft, totalSeconds, session, runBars, state, canPause, onPause }: {
  foeInfo: Pick<DuelFoe, "kind" | "name">;
  me: { nav: number; pct: number };
  foe: { nav: number; pct: number };
  secondsLeft: number;
  totalSeconds: number;
  /** Số nến đã chạy (0..runBars) */
  session: number;
  runBars: number;
  state: "running" | "paused" | "countdown";
  canPause: boolean;
  onPause: () => void;
}) {
  const diff = round2(me.pct - foe.pct);
  const paused = state === "paused";
  return (
    <section aria-label="Tỷ số trận đấu" className="relative overflow-hidden rounded-xl border border-line bg-surface">
      <div aria-hidden className="pointer-events-none absolute -top-24 -left-16 size-64 rounded-full bg-game-accent/8 blur-3xl" />
      <div className="relative flex flex-wrap items-center gap-x-6 gap-y-2.5 px-3 py-2.5 sm:px-5 sm:py-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="hidden size-10 shrink-0 place-items-center rounded-lg border border-game-accent/40 bg-game-accent/10 text-game-accent sm:grid">
            <Swords className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h1 className="m-0 text-[15px] leading-tight font-bold text-fg">Đấu Trường Nến Mù</h1>
            <p className="m-0 text-[13px] text-fg-2">
              Phiên <span className="font-semibold text-fg tabular-nums">{session}/{runBars}</span>
              <span className="text-muted"> · đối thủ {foeInfo.name}</span>
            </p>
          </div>
        </div>

        <div className="order-3 grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-lg bg-sunken/70 px-2.5 py-2 sm:order-none sm:flex sm:w-auto sm:gap-6 sm:bg-transparent sm:p-0">
          <Fighter icon={User} name="Bạn" tone="bg-pos/15 text-pos" nav={me.nav} pct={me.pct} />
          <TimerRing seconds={secondsLeft} total={totalSeconds} state={state} />
          <Fighter icon={foeIcon(foeInfo.kind)} name={foeInfo.name} tone="bg-game-accent/15 text-game-accent" nav={foe.nav} pct={foe.pct} right />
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

      <div className="border-t border-line px-3 pt-2.5 pb-3 sm:px-5">
        <div className="mb-2 flex items-center justify-between text-xs text-muted">
          <span>Thế trận</span>
          <span className={cx("font-semibold tabular-nums", diff === 0 ? "text-ref" : diff > 0 ? "text-pos" : "text-game-accent")}>
            {diff === 0 ? "Ngang nhau" : diff > 0 ? `Bạn dẫn ${fmtSignedDec2(diff).replace("+", "")} điểm %` : `Đối thủ dẫn ${fmtSignedDec2(-diff).replace("+", "")} điểm %`}
          </span>
        </div>
        <div
          className="relative h-2 overflow-hidden rounded-full bg-game-accent/35" role="meter" aria-label="Thế trận"
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(tugOf(diff))}
        >
          <div className="absolute inset-y-0 left-0 rounded-full bg-pos transition-[width] duration-500 ease-out motion-reduce:transition-none" style={{ width: `${tugOf(diff)}%` }} />
          <div aria-hidden className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-bg" />
        </div>
      </div>
    </section>
  );
}

function Fighter({ icon: Icon, name, tone, nav, pct, right = false }: {
  icon: typeof User; name: string; tone: string; nav: number; pct: number; right?: boolean;
}) {
  const p = round2(pct);
  return (
    <div className={cx("flex min-w-0 items-center gap-1.5 sm:gap-2", right && "flex-row-reverse text-right sm:flex-row sm:text-left")}>
      <span className={cx("grid size-7 shrink-0 place-items-center rounded-full sm:size-8", tone)}><Icon className="size-4" aria-hidden /></span>
      <div className="min-w-0 leading-tight">
        <p className={cx("m-0 font-mono text-base font-bold tabular-nums sm:text-lg", pnlTone(p))}>{fmtPct2(p)}</p>
        <p className="m-0 truncate text-xs text-muted">
          <span className="sm:hidden">{name} · {fmtCompactVnd(nav)}</span>
          <span className="hidden sm:inline">{name} · {fmtMoney(nav)}</span>
        </p>
      </div>
    </div>
  );
}

const RING_R = 17;
const RING_C = 2 * Math.PI * RING_R;

function TimerRing({ seconds, total, state }: { seconds: number; total: number; state: "running" | "paused" | "countdown" }) {
  const frac = Math.max(0, Math.min(1, seconds / total));
  const warn = state === "running" && seconds <= WARN_SECONDS;
  const tone = state !== "running" ? "text-faint" : warn ? "text-neg" : "text-game-accent";
  return (
    <div className="flex flex-col items-center gap-0.5 sm:flex-row sm:gap-2" role="timer" aria-label={state === "paused" ? `Tạm dừng, còn ${seconds} giây` : `Còn ${seconds} giây`}>
      <span className={cx("relative grid size-11 place-items-center", tone)}>
        <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90" aria-hidden>
          <circle cx="20" cy="20" r={RING_R} fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="3" />
          <circle
            cx="20" cy="20" r={RING_R} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"
            strokeDasharray={RING_C} strokeDashoffset={RING_C * (1 - frac)}
            className="transition-[stroke-dashoffset] duration-1000 ease-linear motion-reduce:transition-none"
          />
        </svg>
        <span className="font-mono text-[13px] font-bold tabular-nums">{String(seconds).padStart(2, "0")}s</span>
      </span>
      <p className="m-0 hidden text-xs leading-tight whitespace-nowrap text-muted sm:block">
        {state === "paused" ? "Tạm dừng" : state === "countdown" ? "Sắp bắt đầu" : "còn lại"}
      </p>
    </div>
  );
}
