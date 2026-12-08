"use client";

// Thanh trạng thái của Vòng Quay Khủng Hoảng (#103): Quý N/8, NAV (đếm dần), % tích lũy, Max Drawdown và vạch 8 quý
// tô theo kết quả từng quý. Số do server tính, ở đây chỉ định dạng.
import { RefreshCcw } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { fmtMoney, fmtPct2, fmtWeight } from "@/lib/format";
import { equalQuarterPct, toneOf, type CycleRun } from "@/lib/games/cycle";
import { useCountUp } from "@/lib/games/useCountUp";

export function CycleHud({ run, current }: { run: CycleRun; /** Quý đang hiện (1-based) */ current: number }) {
  const nav = useCountUp(run.nav, 900);
  return (
    <section aria-label="Trạng thái danh mục" className="game-card-hi relative overflow-hidden rounded-xl">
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
          <Stat label="Lợi nhuận lũy kế" value={fmtPct2(run.return_pct)} tone={toneOf(run.return_pct)} />
          <Stat label="Max Drawdown" value={run.max_dd_pct > 0 ? `-${fmtWeight(run.max_dd_pct)}` : fmtWeight(0)}
            tone={run.max_dd_pct > 0 ? "text-neg" : "text-ref"}
            meter={Math.min(100, (run.max_dd_pct / 30) * 100)} />
        </dl>
      </div>
      <QuarterTrack run={run} current={current} />
    </section>
  );
}

function Stat({ label, value, tone, className, meter }: { label: string; value: string; tone?: string; className?: string; /** 0–100: thanh trực quan dưới số */ meter?: number }) {
  return (
    <div className={cx("flex min-w-0 flex-col-reverse leading-tight", className)}>
      {meter != null && (
        <span aria-hidden className="mt-1 block h-1 w-full min-w-16 overflow-hidden rounded-full bg-line">
          <span className="block h-full rounded-full bg-neg transition-[width] duration-500" style={{ width: `${meter}%` }} />
        </span>
      )}
      <dt className="text-xs whitespace-nowrap text-muted">{label}</dt>
      <dd className={cx("m-0 font-mono text-[15px] font-bold whitespace-nowrap tabular-nums sm:text-base", tone ?? "text-fg")}>{value}</dd>
    </div>
  );
}

/** 8 mốc quý: quý đã qua ghi tên chu kỳ, viền xanh ngọc nếu thắng Chia đều 25%, hổ phách nếu thua. */
function QuarterTrack({ run, current }: { run: CycleRun; current: number }) {
  return (
    <div className="border-t border-line px-3 pt-2.5 pb-3 sm:px-5">
      <ol className="m-0 grid list-none grid-cols-8 gap-1 p-0 sm:gap-1.5" aria-label="Các quý">
        {Array.from({ length: run.quarters }, (_, i) => {
          const h = run.history[i];
          const now = !h && i + 1 === current;
          const eq = h ? equalQuarterPct(run, h.quarter) : null;
          const win = h && eq != null ? h.quarter_pct > eq : null;
          const state = h
            ? `${h.phase_label}, ${fmtPct2(h.quarter_pct)}${win == null ? "" : win ? ", hơn Chia đều 25%" : ", kém Chia đều 25%"}`
            : now ? "Đang phân bổ" : "Chưa tới";
          return (
            <li key={i} aria-label={`Quý ${i + 1}: ${state}`} aria-current={now ? "step" : undefined}
              title={h ? `${h.title} · ${fmtPct2(h.quarter_pct)}${eq == null ? "" : ` so với Chia đều 25% ${fmtPct2(eq)}`}` : undefined}
              className={cx("flex min-w-0 flex-col items-center gap-0.5 rounded-md border px-0.5 py-1 transition-colors duration-300",
                h ? (win === false ? "border-notice-warn/70 bg-notice-warn/10" : "border-pos/60 bg-pos/10")
                  : now ? "border-game-accent/70 bg-game-accent/10" : "border-line bg-transparent")}>
              <span className={cx("font-mono text-xs tabular-nums", now ? "font-bold text-fg" : h ? "font-semibold text-fg" : "text-muted")}>
                <span className="hidden sm:inline">Quý </span>{i + 1}
              </span>
              <span className="w-full truncate text-center text-[10px] leading-tight text-muted">{h ? h.phase_label : now ? "đang chơi" : "·"}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
