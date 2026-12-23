"use client";

// Thanh trạng thái của Vòng Quay Khủng Hoảng (#103): 8 quý tô màu theo pha đã lộ, tổng tài sản và % tích lũy. Trong lúc kim
// quay vẫn hiện số của quý trước để không lộ kết quả. Số do server tính.
import { cx } from "@/components/ui/Card";
import { fmtMoney, fmtPct, fmtPct2 } from "@/lib/format";
import { phaseOf, toneOf, type CycleQuarter, type CycleRun } from "@/lib/games/cycle";
import { useCountTo } from "@/lib/games/useCountUp";

export function CycleHud({ run, shown, current }: { run: CycleRun; /** Các quý đã công bố */ shown: CycleQuarter[]; /** Quý đang chơi (1-based) */ current: number }) {
  const nav = useCountTo(shown.length ? shown[shown.length - 1].nav : run.capital);
  const total = run.series.nav_pct[shown.length];
  return (
    <section aria-label="Trạng thái quỹ" className="game-card flex flex-wrap items-center gap-x-6 gap-y-2.5 rounded-2xl px-3.5 py-2.5 sm:px-5">
      <h1 className="m-0 w-full text-[17px] leading-tight font-bold text-fg sm:w-auto sm:flex-1">Vòng Quay Khủng Hoảng</h1>
      <ol aria-label="Tám quý" className="m-0 flex w-full list-none justify-between gap-1.5 p-0 sm:w-auto">
        {Array.from({ length: run.quarters }, (_, i) => {
          const h = shown[i];
          const now = !h && i + 1 === current;
          return (
            <li key={i} aria-current={now ? "step" : undefined} title={h ? `${h.phase_label} · ${fmtPct2(h.quarter_pct)}` : undefined}
              aria-label={`Quý ${i + 1}: ${h ? `${h.phase_label}, ${fmtPct2(h.quarter_pct)}` : now ? "đang chơi" : "chưa tới"}`}
              className={cx("grid size-[30px] place-items-center rounded-full border-2 font-mono text-[13px] font-semibold tabular-nums transition-colors",
                h ? "border-transparent text-bg" : now ? "border-game-cycle text-fg ring-4 ring-game-cycle/25" : "border-line-strong text-muted")}
              style={h ? { background: phaseOf(h.phase).color } : undefined}>{i + 1}</li>
          );
        })}
      </ol>
      <p className="m-0 flex items-baseline gap-2 font-bold whitespace-nowrap tabular-nums">
        <span className="text-xl text-fg sm:text-[22px]">{fmtMoney(Math.round(nav))}</span>
        <span className={cx("text-sm", toneOf(total))}>{fmtPct(total)}</span>
      </p>
    </section>
  );
}
