// Thanh trên cùng của Dự Đoán Phiên Mai (#103): đang ở đâu, giờ chốt sổ, chuỗi ngày gieo, Hạt Mầm.
import { Clock3, Flame, Sprout } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { fmtCountdown, fmtInt } from "@/lib/format";

const WARN_MS = 10 * 60 * 1000;

export function GardenHud({ title, streak, seeds, remain }: { title: string; streak: number; seeds: number; remain?: number | null }) {
  return (
    <section aria-label="Trạng thái" className="game-card flex min-h-[52px] items-center gap-3 rounded-2xl px-3.5 py-2 sm:gap-5 sm:px-5">
      <h1 className="m-0 min-w-0 flex-1 text-base leading-tight font-bold text-fg sm:text-lg">{title}</h1>
      {remain != null && (
        <p role="timer" title="Còn lại tới giờ chốt sổ" className={cx("m-0 flex items-center gap-1.5 font-mono text-sm font-semibold whitespace-nowrap tabular-nums", remain <= WARN_MS ? "text-neg" : "text-fg-2")}>
          <Clock3 className="size-4 max-sm:hidden" aria-hidden />{fmtCountdown(remain)}
        </p>
      )}
      <p title="Số phiên liên tiếp đã gieo" aria-label={`Chuỗi ${streak} phiên`} className="m-0 flex items-center gap-1 font-semibold text-game-pulse tabular-nums"><Flame className="size-4" aria-hidden />{fmtInt(streak)}</p>
      <p aria-label={`${seeds} Hạt Mầm`} className="m-0 flex items-center gap-1 text-lg font-bold text-pos tabular-nums sm:text-xl"><Sprout className="size-5" aria-hidden />{fmtInt(seeds)}</p>
    </section>
  );
}
