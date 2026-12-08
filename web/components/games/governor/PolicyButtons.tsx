"use client";

// 3 quyết định chính sách của Thống Đốc Ngân Hàng (#103): phím bấm nổi khối có phím tắt [1] [2] [3], lãi suất điều hành
// sau quyết định ("4,50% → 5,00%"). Không xem trước kết quả (sẽ lộ đáp án), chỉ có vạch sức ép ở thanh. Màn hẹp có thanh 3 nút
// dính đáy (`PolicyDock`), chỉ dựng ở màn hẹp để nút Lắng Nghe không bị đẩy lên ở màn rộng.
import { ArrowDown, ArrowUp, Equal, type LucideIcon } from "lucide-react";
import { useSyncExternalStore } from "react";
import { cx } from "@/components/ui/Card";
import { POLICIES, fmtRateValue } from "@/lib/games/governor";
import type { Policy } from "@/lib/games/governorEvents";

const ICON: Record<Policy, LucideIcon> = { up: ArrowUp, hold: Equal, cut: ArrowDown };
const HINT: Record<Policy, string> = {
  up: "Hạ nhiệt lạm phát, giữ giá VND; tăng trưởng chậm lại",
  hold: "Chờ thêm số liệu, để biến cố tự tác động",
  cut: "Kích cầu, đỡ tăng trưởng; lạm phát và tỷ giá chịu sức ép",
};

export function PolicyButtons({ rate, locked, onChoose }: { rate: number; locked: boolean; onChoose: (p: Policy) => void }) {
  return (
    <div role="group" aria-label="Quyết định lãi suất" className="flex flex-col gap-2.5">
      {POLICIES.map((p) => {
        const Icon = ICON[p.id];
        return (
          <button key={p.id} type="button" disabled={locked} onClick={() => onChoose(p.id)}
            aria-keyshortcuts={p.key}
            className={cx(
              "group game-card relative flex min-h-[76px] cursor-pointer items-center gap-3 rounded-xl border-2 border-game-governor/30 px-3.5 py-3 text-left",
              "shadow-[0_4px_0_var(--color-game-shadow)] transition-[transform,box-shadow,border-color] duration-150",
              "hover:enabled:-translate-y-0.5 hover:enabled:border-game-governor focus-visible:border-game-governor focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-game-governor",
              "active:enabled:translate-y-1 active:enabled:shadow-[0_0_0_var(--color-game-shadow)] disabled:cursor-not-allowed disabled:opacity-50",
            )}>
            <kbd className="grid size-8 shrink-0 place-items-center rounded-md border border-line-strong bg-game-elev-3 font-mono text-sm font-bold text-fg shadow-[0_2px_0_var(--color-game-shadow)]">{p.key}</kbd>
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-game-governor/12 text-game-governor"><Icon className="size-5" aria-hidden /></span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="flex flex-wrap items-baseline gap-x-2 text-[15px] font-extrabold text-fg">
                {p.label}
                <span className="font-mono text-xs font-semibold text-fg-2 tabular-nums">
                  {p.delta === 0 ? fmtRateValue(rate) : `${fmtRateValue(rate)} → ${fmtRateValue(rate + p.delta)}`}
                </span>
              </span>
              <span className="text-xs leading-snug text-muted">{HINT[p.id]}</span>
            </span>
          </button>
        );
      })}
      <p className="m-0 hidden text-center text-xs text-muted lg:block">Phím tắt <kbd className="font-mono">1</kbd> <kbd className="font-mono">2</kbd> <kbd className="font-mono">3</kbd> · <kbd className="font-mono">P</kbd> tạm dừng</p>
    </div>
  );
}

const LG = "(min-width: 64rem)";
function subscribeLg(fn: () => void) {
  const mq = window.matchMedia(LG);
  mq.addEventListener("change", fn);
  return () => mq.removeEventListener("change", fn);
}

/** Điện thoại: thanh 3 nút dính đáy để chốt không cần cuộn; `data-floating-bottom` đẩy nút Lắng Nghe lên trên. */
export function PolicyDock({ locked, onChoose }: { locked: boolean; onChoose: (p: Policy) => void }) {
  const wide = useSyncExternalStore(subscribeLg, () => window.matchMedia(LG).matches, () => true);
  if (wide) return null;
  return (
    <div role="group" aria-label="Quyết định lãi suất nhanh" data-floating-bottom
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-3 gap-2 border-t border-line bg-surface/95 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
      {POLICIES.map((p) => {
        const Icon = ICON[p.id];
        return (
          <button key={p.id} type="button" disabled={locked} onClick={() => onChoose(p.id)}
            className="game-card flex h-12 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-game-governor/40 text-game-governor disabled:cursor-not-allowed disabled:opacity-50">
            <Icon className="size-4" aria-hidden />
            <span className="text-xs font-extrabold text-fg">{p.short}{p.delta !== 0 && <span className="font-mono tabular-nums"> {p.delta > 0 ? "+" : "-"}0,5%</span>}</span>
          </button>
        );
      })}
    </div>
  );
}
