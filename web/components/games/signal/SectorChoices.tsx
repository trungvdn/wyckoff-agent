"use client";

// 3 nhóm ngành của Tín Hiệu Vĩ Mô (#103): phím bấm nổi khối có phím tắt [1] [2] [3], tên và một dòng mô tả ngành. Sau khi
// chốt: nhóm đúng viền xanh kèm dấu tích và chữ "Đáp án", lựa chọn sai viền đỏ kèm dấu X và chữ "Bạn chọn" (không chỉ dựa vào
// màu), nhóm còn lại mờ đi. Màn hẹp có thanh 3 nút dính đáy (`SectorDock`), chỉ dựng ở màn hẹp.
import {
  Building2, CandlestickChart, Check, Fuel, HardHat, Landmark, Plane, Ship, ShoppingBasket, Shirt, X, type LucideIcon,
} from "lucide-react";
import { motion } from "framer-motion";
import { useSyncExternalStore } from "react";
import { cx } from "@/components/ui/Card";
import type { RoundResult } from "@/lib/games/macroSignal";
import { SECTORS, type SectorId } from "@/lib/games/macroSignalCases";

export const SECTOR_ICON: Record<SectorId, LucideIcon> = {
  bank: Landmark, realestate: Building2, securities: CandlestickChart, export: Shirt, staples: ShoppingBasket,
  logistics: Ship, oil: Fuel, construction: HardHat, aviation: Plane,
};

export function SectorChoices({ options, locked, result, onChoose }: {
  options: readonly SectorId[]; locked: boolean; result: RoundResult | undefined; onChoose: (s: SectorId) => void;
}) {
  const done = result != null;
  return (
    <div className="game-card flex h-full flex-col gap-2.5 rounded-2xl p-3 sm:p-4">
      <h2 className="m-0 text-sm font-bold text-fg">{done ? "Đáp án vòng này" : "Nhóm ngành nào hưởng lợi mạnh nhất?"}</h2>
      <div role="group" aria-label="Chọn nhóm ngành" className="flex flex-col gap-2.5">
        {options.map((id, i) => {
          const Icon = SECTOR_ICON[id];
          const isAnswer = done && id === result.case.answer;
          const isWrongPick = done && id === result.choice && !result.correct;
          return (
            <motion.button key={id} type="button" disabled={locked || done} onClick={() => onChoose(id)} aria-keyshortcuts={String(i + 1)}
              animate={isWrongPick ? { x: [0, -6, 6, -4, 4, 0] } : isAnswer ? { scale: [1, 1.03, 1] } : undefined}
              transition={{ duration: 0.4 }}
              className={cx(
                "group relative flex min-h-[76px] cursor-pointer items-center gap-3 rounded-xl border-2 px-3.5 py-3 text-left",
                "shadow-[0_4px_0_var(--color-game-shadow)] transition-[transform,box-shadow,border-color,opacity,background-color] duration-150",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-game-signal",
                !done && "game-card-hi border-game-signal/30 hover:enabled:-translate-y-0.5 hover:enabled:border-game-signal active:enabled:translate-y-1 active:enabled:shadow-[0_0_0_var(--color-game-shadow)] disabled:cursor-not-allowed disabled:opacity-50",
                isAnswer && "cursor-default border-pos bg-pos-soft",
                isWrongPick && "cursor-default border-neg bg-neg-soft",
                done && !isAnswer && !isWrongPick && "cursor-default border-line bg-sunken opacity-55",
              )}>
              <kbd className="grid size-8 shrink-0 place-items-center rounded-md border border-line-strong bg-game-elev-3 font-mono text-sm font-bold text-fg shadow-[0_2px_0_var(--color-game-shadow)]">{i + 1}</kbd>
              <span className={cx("grid size-10 shrink-0 place-items-center rounded-full",
                isAnswer ? "bg-pos/20 text-pos" : isWrongPick ? "bg-neg/20 text-neg" : "bg-game-signal/12 text-game-signal")}>
                <Icon className="size-5" aria-hidden />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-[15px] font-extrabold text-fg">{SECTORS[id].name}</span>
                <span className="text-xs leading-snug text-muted">{SECTORS[id].hint}</span>
              </span>
              {isAnswer && <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-pos px-2 py-0.5 text-xs font-bold text-on-pos"><Check className="size-3.5" aria-hidden />Đáp án</span>}
              {isWrongPick && <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-neg px-2 py-0.5 text-xs font-bold text-on-neg"><X className="size-3.5" aria-hidden />Bạn chọn</span>}
            </motion.button>
          );
        })}
      </div>
      <p className="m-0 mt-auto hidden text-center text-xs text-muted lg:block">
        Phím tắt <kbd className="font-mono">1</kbd> <kbd className="font-mono">2</kbd> <kbd className="font-mono">3</kbd> · <kbd className="font-mono">P</kbd> tạm dừng{done && <> · <kbd className="font-mono">Enter</kbd> vòng sau</>}
      </p>
    </div>
  );
}

const LG = "(min-width: 64rem)";
function subscribeLg(fn: () => void) {
  const mq = window.matchMedia(LG);
  mq.addEventListener("change", fn);
  return () => mq.removeEventListener("change", fn);
}

/** Điện thoại: thanh 3 nút dính đáy để chốt không cần cuộn; `data-floating-bottom` đẩy nút Hỗ trợ lên trên. */
export function SectorDock({ options, locked, onChoose, timer }: {
  options: readonly SectorId[]; locked: boolean; onChoose: (s: SectorId) => void;
  /** Hàng đồng hồ phía trên 3 nút */
  timer?: React.ReactNode;
}) {
  const wide = useSyncExternalStore(subscribeLg, () => window.matchMedia(LG).matches, () => true);
  if (wide) return null;
  return (
    <div data-floating-bottom
      className="fixed inset-x-0 bottom-0 z-40 flex flex-col gap-2 border-t border-line bg-surface/95 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
      {timer}
      <div role="group" aria-label="Chọn nhóm ngành nhanh" className="grid grid-cols-3 gap-2">
      {options.map((id, i) => {
        const Icon = SECTOR_ICON[id];
        return (
          <button key={id} type="button" disabled={locked} onClick={() => onChoose(id)}
            className="game-card flex min-h-16 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border-2 border-game-signal/40 px-1 py-1.5 text-game-signal disabled:cursor-not-allowed disabled:opacity-50">
            <span className="inline-flex items-center gap-1"><kbd className="font-mono text-[11px] font-bold text-muted">{i + 1}</kbd><Icon className="size-4" aria-hidden /></span>
            <span className="text-center text-xs leading-tight font-extrabold text-fg">{SECTORS[id].name}</span>
          </button>
        );
      })}
      </div>
    </div>
  );
}
