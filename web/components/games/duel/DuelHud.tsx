"use client";

// Thanh trạng thái của Đấu Trường Nến Mù (#103), cùng kiểu HUD với Thám Tử Báo Cáo Tài Chính: ô icon, tên trò chơi, nến
// đang hiện trên tổng số nến (cùng cách đánh số với trục biểu đồ, nhật ký, tổng kết) và trạng thái trận; hai thẻ Bạn /
// đối thủ (% lợi nhuận và tài sản tạm tính theo giá đóng cửa, chưa trừ phí thuế khi bán), đồng hồ vòng (đỏ ở 10 giây
// cuối, xám khi tạm dừng), nút tạm dừng; dải dưới là thanh kéo co theo chênh lệch lợi nhuận.
import { Pause, Play, User } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { pnlTone } from "@/components/paper/labels";
import { fmtCompactVnd, fmtDec2, fmtMoney, fmtPct2 } from "@/lib/format";
import { round2, type DuelFoe } from "@/lib/games/duel";
import { foeIcon } from "./DuelLobby";

const WARN_SECONDS = 10;

/** Thanh kéo co: lệch 1 điểm % thì dịch 5% bề rộng, tối đa 45% về mỗi phía. */
const tugOf = (diff: number) => 50 + Math.max(-45, Math.min(45, diff * 5));

export type HudState = "countdown" | "running" | "paused" | "ended";
const STATE_TEXT: Record<HudState, string> = { countdown: "Sắp bắt đầu", running: "Đang chạy", paused: "Tạm dừng", ended: "Hết giờ" };

export type Ammo = { buys: number; maxBuys: number; sells: number; maxSells: number };

export function DuelHud({ foeInfo, me, foe, secondsLeft, totalSeconds, bar, totalBars, state, canPause, onPause, ammo }: {
  foeInfo: Pick<DuelFoe, "kind" | "name" | "pending">;
  me: { nav: number; pct: number };
  foe: { nav: number; pct: number };
  secondsLeft: number;
  totalSeconds: number;
  /** Nến đang hiện, đánh số từ 1 như trục biểu đồ */
  bar: number;
  totalBars: number;
  state: HudState;
  canPause: boolean;
  onPause: () => void;
  /** Lượt Mua, Bán đã dùng của người chơi: hiện dạng viên đạn dưới tên */
  ammo: Ammo;
}) {
  const diff = round2(me.pct - foe.pct);
  const paused = state === "paused";
  const lead = foeInfo.pending ? "Đối thủ chưa đấu: so kết quả sau"
    : diff === 0 ? "Ngang nhau" : diff > 0 ? `Bạn dẫn ${fmtDec2(diff)} điểm %` : `Đối thủ dẫn ${fmtDec2(-diff)} điểm %`;
  return (
    <section aria-label="Tỷ số trận đấu" className="game-card relative overflow-hidden rounded-xl border border-transparent">
      <div aria-hidden className="pointer-events-none absolute -top-24 -left-16 size-64 rounded-full bg-pos/8 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full bg-game-duel/10 blur-3xl" />
      <div className="relative grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 py-3 sm:gap-6 sm:px-6">
        <Fighter icon={User} name="Bạn" tone="bg-pos/15 text-pos" nav={me.nav} pct={me.pct} ammo={ammo} />
        <div className="flex flex-col items-center gap-1">
          <TimerRing seconds={secondsLeft} total={totalSeconds} state={state} />
          <p className="m-0 text-xs whitespace-nowrap text-fg-2">
            Nến <b className="font-mono text-fg tabular-nums">{bar}/{totalBars}</b>
            <span className={cx("font-semibold", state === "running" ? "text-pos" : state === "ended" ? "text-neg" : "text-game-duel")}> · {STATE_TEXT[state]}</span>
          </p>
          <button
            type="button" onClick={onPause} disabled={!canPause} aria-pressed={paused}
            aria-label={paused ? "Tiếp tục (phím P)" : "Tạm dừng (phím P)"} title={paused ? "Tiếp tục (phím P)" : "Tạm dừng (phím P)"}
            className={cx(
              "mt-0.5 inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-line bg-raised px-2 text-xs font-semibold text-fg-2 transition-colors",
              "hover:enabled:border-line-strong hover:enabled:text-fg disabled:cursor-not-allowed disabled:opacity-40",
              paused && "border-game-duel text-game-duel",
            )}
          >
            {paused ? <Play className="size-3.5" aria-hidden /> : <Pause className="size-3.5" aria-hidden />}{paused ? "Tiếp tục" : "Tạm dừng"}
          </button>
        </div>
        <Fighter icon={foeIcon(foeInfo.kind)} name={foeInfo.name} tone="bg-game-duel/15 text-game-duel" nav={foe.nav} pct={foe.pct} right pending={foeInfo.pending} />
      </div>

      {/* Thanh giằng co lợi thế: xanh là phần của bạn, xanh điện là của đối thủ */}
      <div className="relative border-t border-line px-3 pt-2 pb-2.5 sm:px-6">
        <div className="mb-1.5 flex items-center justify-between gap-2 text-xs text-muted">
          <span>Lợi thế <span className="hidden sm:inline">· tạm tính, chưa trừ phí thuế khi bán</span></span>
          <span className={cx("font-semibold tabular-nums", foeInfo.pending ? "text-muted" : diff === 0 ? "text-ref" : diff > 0 ? "text-pos" : "text-game-duel")}>{lead}</span>
        </div>
        <div
          className="relative h-1.5 overflow-hidden rounded-full bg-game-duel/40" role="meter" aria-label="Thế trận"
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(tugOf(diff))} aria-valuetext={lead}
        >
          <div className="absolute inset-y-0 left-0 rounded-full bg-pos shadow-[0_0_8px_var(--color-pos)] transition-[width] duration-500 ease-out motion-reduce:transition-none" style={{ width: `${tugOf(diff)}%` }} />
          <div aria-hidden className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-bg" />
        </div>
      </div>
    </section>
  );
}

function Fighter({ icon: Icon, name, tone, nav, pct, right = false, pending = false, ammo }: {
  icon: typeof User; name: string; tone: string; nav: number; pct: number; right?: boolean; pending?: boolean; ammo?: Ammo;
}) {
  const p = round2(pct);
  return (
    <div className={cx("flex min-w-0 items-center gap-2 sm:gap-3", right && "flex-row-reverse text-right")}>
      <span className={cx("hidden size-11 shrink-0 place-items-center rounded-xl sm:grid", tone)}><Icon className="size-5.5" aria-hidden /></span>
      <div className="min-w-0 leading-tight">
        <p className="m-0 truncate text-xs font-semibold text-muted">{name}</p>
        {pending ? (
          <p className="m-0 font-mono text-2xl font-black text-muted">?</p>
        ) : (
          <p className={cx("m-0 font-mono text-xl font-black tabular-nums sm:text-3xl", pnlTone(p))} aria-label={`${name}: lợi nhuận tạm tính ${fmtPct2(p)}, tài sản ${fmtMoney(nav)}`}>{fmtPct2(p)}</p>
        )}
        {ammo ? (
          <p className={cx("m-0 mt-0.5 flex items-center gap-2 text-[11px] text-muted", right && "justify-end")} aria-label={`Còn ${ammo.maxBuys - ammo.buys} lượt Mua, ${ammo.maxSells - ammo.sells} lượt Bán`}>
            <Pips label="M" used={ammo.buys} max={ammo.maxBuys} on="text-pos" /><Pips label="B" used={ammo.sells} max={ammo.maxSells} on="text-neg" />
          </p>
        ) : !pending ? (
          <p className="m-0 mt-0.5 truncate text-[11px] text-muted tabular-nums"><span className="sm:hidden">{fmtCompactVnd(nav)}</span><span className="hidden sm:inline">{fmtMoney(nav)}</span></p>
        ) : null}
      </div>
    </div>
  );
}

/** Viên đạn: tròn đặc là lượt còn lại, rỗng là đã dùng */
function Pips({ label, used, max, on }: { label: string; used: number; max: number; on: string }) {
  return (
    <span className="inline-flex items-center gap-1" aria-hidden>
      <span className="font-semibold">{label}</span>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={cx("size-2 rounded-full border border-current", i >= used ? cx(on, "bg-current") : "text-faint")} />
      ))}
    </span>
  );
}

const RING_R = 17;
const RING_C = 2 * Math.PI * RING_R;

function TimerRing({ seconds, total, state }: { seconds: number; total: number; state: HudState }) {
  const frac = Math.max(0, Math.min(1, seconds / total));
  const warn = state === "running" && seconds <= WARN_SECONDS;
  const tone = state === "ended" ? "text-neg" : state !== "running" ? "text-faint" : warn ? "text-neg" : "text-game-duel";
  return (
    <div className="flex flex-col items-center" role="timer" aria-label={state === "ended" ? "Hết giờ" : state === "paused" ? `Tạm dừng, còn ${seconds} giây` : `Còn ${seconds} giây`}>
      <span className={cx("relative grid size-14 place-items-center", tone, warn && "animate-game-heartbeat motion-reduce:animate-none")}>
        <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90" aria-hidden>
          <circle cx="20" cy="20" r={RING_R} fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="3" />
          <circle
            cx="20" cy="20" r={RING_R} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"
            strokeDasharray={RING_C} strokeDashoffset={RING_C * (1 - frac)}
            className="transition-[stroke-dashoffset] duration-1000 ease-linear motion-reduce:transition-none"
          />
        </svg>
        <span className="font-mono text-base font-black tabular-nums">{String(seconds).padStart(2, "0")}s</span>
      </span>
    </div>
  );
}
