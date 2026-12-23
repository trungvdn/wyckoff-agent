// Một luống của Dự Đoán Phiên Mai (#103): dải 20 phiên, năm ô đất bấm để gieo, dòng nhãn có nút bớt hạt. Đã khóa hoặc đã chấm thì
// chỗ nút bớt hiện số hạt của bạn so với hệ thống, hoặc tỷ lệ hạt của cả vườn.
import { Minus } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { fmtInt, fmtPct2, fmtPctInt } from "@/lib/format";
import type { PulseBed, PulseStrip } from "@/lib/games/pulse";
import { Butterfly, GardenSky, PlotArt, skyClass } from "./GardenArt";
import { HistoryStrip } from "./HistoryStrip";

export interface BedState {
  plots: number[];
  /** Ô trúng, chỉ có khi đã chấm luống này */
  win?: number | null;
  pct?: number | null;
  machine?: number[] | null;
  crowd?: number[] | null;
  /** Trời sáng, bướm đang ở ô này */
  fly?: number | null;
}

export function GardenBed({ bed, index, state, yields, strip, onAdd, onTake }: {
  bed: PulseBed;
  index: 0 | 1;
  state: BedState;
  yields: number[];
  strip: PulseStrip | null;
  onAdd?: (zone: number) => void;
  onTake?: (zone: number) => void;
}) {
  const { plots, machine, crowd, fly } = state;
  const win = state.win ?? null;
  const done = win != null;
  const day = done || fly != null;
  const bag = yields.length - 1;
  const left = bag - plots.reduce((a, b) => a + b, 0);
  return (
    <section aria-label={bed.title} className="game-card-hi flex min-w-0 flex-col overflow-hidden rounded-2xl">
      <div className="flex min-h-[58px] items-center gap-2.5 px-3 pt-2 pb-1.5 sm:px-3.5">
        <div className="min-w-0 flex-1">
          <h2 className="m-0 text-[17px] leading-tight font-bold whitespace-nowrap text-fg lg:text-[19px]">{bed.title}</h2>
          <p className="m-0 text-[13px] leading-snug text-muted">{index === 0 ? "20 phiên qua" : "Khối lượng, cột đậm là nay"}</p>
        </div>
        {done ? <b className="text-lg text-fg tabular-nums">{fmtPct2(state.pct)}</b> : (
          <span role="img" aria-label={`Còn ${left} trên ${bag} hạt`} className="flex gap-0.5 sm:gap-[3px]">
            {Array.from({ length: bag }, (_, i) => (
              <span key={i} className={cx("h-3.5 w-2 rounded-[50%_50%_50%_50%/62%_62%_38%_38%] transition-colors sm:w-[9px]", i < left ? "bg-game-pulse" : "bg-line-strong/60")} />
            ))}
          </span>
        )}
      </div>
      <div className="mx-2.5 mb-2 h-16 overflow-hidden rounded-[10px] bg-sunken sm:mx-3.5 lg:h-[92px]">
        <HistoryStrip strip={strip} bed={index} edges={bed.edges} />
      </div>
      <div className={cx("relative grid h-32 grid-cols-5 overflow-hidden lg:h-[200px]", skyClass(day))}>
        <GardenSky day={day} />
        {bed.zones.map((z, i) => {
          const hit = i === win;
          const gain = yields[plots[i]];
          const art = <PlotArt seeds={plots[i]} bloom={hit} dim={done && !hit} />;
          const mark = (done ? hit : plots[i] > 0) && (
            <span className={cx("absolute inset-x-0 top-2 text-center text-[17px] font-bold tabular-nums", day ? "text-garden-ink" : "text-garden-moon")}>+{fmtInt(gain)}</span>
          );
          const cell = cx("relative block h-full min-w-0 border-0 p-0", i > 0 && "border-l border-garden-moon/15", hit && "z-[2] bg-linear-to-b from-garden-moon/50 to-transparent");
          return onAdd ? (
            <button key={z.label} type="button" aria-disabled={left === 0} onClick={() => { if (left > 0) onAdd(i); }}
              aria-label={`${z.label}, ${z.range}: ${plots[i]} hạt, trúng thì được ${gain}. Bấm để thêm hạt`}
              className={cx(cell, "bg-transparent focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-game-pulse", left > 0 ? "cursor-pointer hover:bg-garden-moon/12" : "cursor-default")}>
              {art}{mark}
            </button>
          ) : <div key={z.label} className={cell}>{art}{mark}</div>;
        })}
        {fly != null && <Butterfly zone={fly} />}
        {done && <Butterfly zone={win} low />}
      </div>
      <div className="grid flex-1 grid-cols-5">
        {bed.zones.map((z, i) => (
          <div key={z.label} style={{ borderTopColor: `var(--color-plot-${bed.id}-${i})` }}
            className={cx("flex min-w-0 flex-col items-center justify-between gap-1 border-t-[5px] px-0.5 pt-1.5 pb-2 text-center", i === win && "bg-game-pulse/20")}>
            <p className="m-0">
              <b className="block text-[13px] leading-tight tracking-tight whitespace-nowrap text-fg sm:text-sm sm:tracking-normal lg:text-[15px]">{z.label}</b>
              <span className="mt-0.5 block text-[12px] leading-tight text-muted tabular-nums sm:text-[13px]">{z.range}</span>
            </p>
            {onTake ? (
              <button type="button" aria-disabled={plots[i] === 0} onClick={() => { if (plots[i] > 0) onTake(i); }} aria-label={`${z.label}: bớt một hạt`}
                className={cx("grid h-11 w-full max-w-16 place-items-center rounded-[10px] border border-line-strong bg-game-elev-3 text-fg", plots[i] ? "cursor-pointer hover:border-current" : "cursor-default opacity-35")}>
                <Minus className="size-5" aria-hidden />
              </button>
            ) : (
              <p className="m-0 flex h-11 flex-col justify-center text-[13px] leading-tight text-fg-2 tabular-nums">
                <Line label="bạn" value={fmtInt(plots[i])} />
                {machine ? <Line label="máy" value={fmtInt(machine[i])} /> : crowd ? <Line label="cả vườn" value={fmtPctInt(crowd[i])} stack /> : null}
              </p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

function Line({ label, value, stack }: { label: string; value: ReactNode; stack?: boolean }) {
  return <span className="whitespace-nowrap"><span className={cx(stack && "max-sm:sr-only")}>{label} </span><b className="text-[15px] text-fg">{value}</b></span>;
}
