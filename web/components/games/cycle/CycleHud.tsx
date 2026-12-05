"use client";

// Thanh trạng thái của Vòng Quay Khủng Hoảng (#103): Quý N/8, NAV (đếm dần), % tích lũy, Max Drawdown và vạch 8 quý
// tô theo kết quả từng quý. Số do server tính, ở đây chỉ định dạng.
import { RefreshCcw } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { fmtMoney, fmtPct2, fmtWeight } from "@/lib/format";
import { toneOf, type CycleRun } from "@/lib/games/cycle";
import { useCountUp } from "@/lib/games/useCountUp";

export function CycleHud({ run, current }: { run: CycleRun; /** Quý đang hiện (1-based) */ current: number }) {
  const nav = useCountUp(run.nav, 900);
  return (
    <section aria-label="Trạng thái danh mục" className="relative overflow-hidden rounded-xl border border-line bg-surface">
      <div aria-hidden className="pointer-events-none absolute -top-24 -left-16 size-64 rounded-full bg-game-accent/8 blur-3xl" />
      <div className="relative flex flex-wrap items-center gap-x-6 gap-y-2.5 px-3 py-2.5 sm:px-5 sm:py-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="hidden size-10 shrink-0 place-items-center rounded-lg border border-game-accent/40 bg-game-accent/10 text-game-accent sm:grid">
            <RefreshCcw className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h1 className="m-0 text-[15px] leading-tight font-bold text-fg">Vòng Quay Khủng Hoảng</h1>
            <p className="m-0 text-[13px] text-fg-2">
              Quý <span className="font-semibold text-fg tabular-nums">{Math.min(current, run.quarters)}/{run.quarters}</span>
            </p>
          </div>
        </div>
        <dl className="order-3 m-0 grid w-full grid-cols-2 gap-2 rounded-lg bg-sunken/70 px-2.5 py-2 sm:order-none sm:flex sm:w-auto sm:items-center sm:gap-6 sm:bg-transparent sm:p-0">
          <Stat label="Tổng tài sản (NAV)" value={fmtMoney(Math.round(nav))} className="col-span-2 sm:col-span-1" />
          <Stat label="Tích lũy" value={fmtPct2(run.return_pct)} tone={toneOf(run.return_pct)} />
          <Stat label="Max Drawdown" value={run.max_dd_pct > 0 ? `-${fmtWeight(run.max_dd_pct)}` : fmtWeight(0)}
            tone={run.max_dd_pct > 0 ? "text-neg" : "text-ref"} />
        </dl>
      </div>
      <QuarterTrack run={run} current={current} />
    </section>
  );
}

function Stat({ label, value, tone, className }: { label: string; value: string; tone?: string; className?: string }) {
  return (
    <div className={cx("flex min-w-0 flex-col-reverse leading-tight", className)}>
      <dt className="text-xs whitespace-nowrap text-muted">{label}</dt>
      <dd className={cx("m-0 font-mono text-[15px] font-bold whitespace-nowrap tabular-nums sm:text-base", tone ?? "text-fg")}>{value}</dd>
    </div>
  );
}

function QuarterTrack({ run, current }: { run: CycleRun; current: number }) {
  return (
    <div className="border-t border-line px-3 pt-2.5 pb-3 sm:px-5">
      <ol className="m-0 grid list-none grid-cols-8 gap-1.5 p-0" aria-label="Các quý">
        {Array.from({ length: run.quarters }, (_, i) => {
          const h = run.history[i];
          const now = !h && i + 1 === current;
          const state = h ? `${h.phase_label}, ${fmtPct2(h.quarter_pct)}` : now ? "Đang phân bổ" : "Chưa tới";
          return (
            <li key={i} aria-label={`Quý ${i + 1}: ${state}`} aria-current={now ? "step" : undefined} className="flex flex-col gap-1">
              <span className={cx("h-1.5 rounded-full transition-colors duration-300",
                h ? (h.quarter_pct > 0 ? "bg-pos" : h.quarter_pct < 0 ? "bg-neg" : "bg-ref") : now ? "bg-game-accent/70" : "bg-line")} />
              <span className={cx("text-xs tabular-nums", now ? "font-semibold text-fg" : "text-muted")}>
                <span className="hidden sm:inline">Quý </span>{i + 1}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
