"use client";

// Bàn gieo của Dự Đoán Phiên Mai (#103): hai luống và thanh điều khiển, dùng cho phiếu thật và vườn tập.
import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import type { PulseBed, PulsePlots, PulseStrip } from "@/lib/games/pulse";
import { EMPTY_PLOTS, seedsLeft } from "@/lib/games/pulse";
import { GardenBed } from "./GardenBed";
import { GHOST, PRIMARY } from "./styles";

export function SowBoard({ beds, yields, strip, initial, submit, busy, error, onSubmit, onCancel }: {
  beds: PulseBed[];
  yields: number[];
  strip: PulseStrip | null;
  initial?: PulsePlots | null;
  submit: string;
  busy?: boolean;
  error?: string | null;
  onSubmit: (plots: PulsePlots) => void;
  onCancel?: () => void;
}) {
  const [plots, setPlots] = useState<PulsePlots>(initial ?? EMPTY_PLOTS);
  const left = seedsLeft(plots, yields);
  const change = (bed: number, zone: number, by: 1 | -1) =>
    setPlots((p) => p.map((row, b) => (b === bed ? row.map((n, z) => (z === zone ? n + by : n)) : row)));
  return (
    <>
      <div className="grid gap-2 lg:grid-cols-2 lg:gap-3">
        {beds.map((b, i) => (
          <GardenBed key={b.id} bed={b} index={i as 0 | 1} state={{ plots: plots[i] }} yields={yields} strip={strip}
            onAdd={(z) => change(i, z, 1)} onTake={(z) => change(i, z, -1)} />
        ))}
      </div>
      <section aria-label="Bàn điều khiển" className="game-card z-10 flex items-center gap-3 rounded-2xl py-2 pr-[4.5rem] pl-3 max-lg:sticky max-lg:bottom-3 lg:min-h-32 lg:gap-5 lg:px-5 lg:py-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm leading-snug text-fg-2 lg:text-base">
          <p className="m-0"><b className="text-fg">Bấm vào ô để gieo.</b><span className="max-sm:hidden"> Trúng ô nào, hoa nở ô đó.</span></p>
          <p className="m-0 max-lg:hidden">Trồng dày thì chen nhau: hạt đầu được {yields[1]}, càng về sau càng ít. Số trên ô là phần hái được nếu trúng.</p>
          {error && <p role="alert" className="m-0 text-sm text-neg">{error}</p>}
        </div>
        <div className="flex shrink-0 flex-col gap-2">
          <button type="button" disabled={left > 0 || busy} onClick={() => onSubmit(plots)} className={PRIMARY}>
            {busy && <LoaderCircle className="size-5 animate-spin" aria-hidden />}{left > 0 ? `Còn ${left} hạt` : submit}
          </button>
          <div className="flex gap-2 max-lg:hidden">
            <button type="button" onClick={() => setPlots(EMPTY_PLOTS)} className={`${GHOST} flex-1`}>Gom hạt lại</button>
            {onCancel && <button type="button" onClick={onCancel} className={`${GHOST} flex-1`}>Thôi</button>}
          </div>
        </div>
      </section>
    </>
  );
}
