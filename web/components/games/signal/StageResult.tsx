// Kết quả một chặng của Tín Hiệu Vĩ Mô (#103): được bao nhiêu Hạt Mầm, ba cờ hệ thống sẽ cắm kèm lý do, lý do của cờ bạn đoán sai.
import { ArrowDown, ArrowUp, Flag, Sprout } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import type { StageLog } from "@/lib/games/macroSignal";
import { bestFlags, maxGain, moveOf, reasonOf } from "@/lib/games/macroSignalCases";

export function StageResult({ log, sunk }: { log: StageLog; sunk: boolean }) {
  const { stage, flags, gain, lost } = log;
  const top = bestFlags(stage), max = maxGain(stage);
  const right = Object.keys(flags).length - lost;
  const perfect = lost === 0 && gain === max;
  const missed = Object.entries(flags).map(([i, dir]) => ({ i: Number(i), dir }))
    .filter((f) => moveOf(stage.boats[f.i], stage.push) * f.dir <= 0 && !top.some((x) => x.i === f.i));
  const title = sunk ? "Thuyền đắm!" : lost ? (right ? `Đúng ${right}, sai ${lost}` : "Sóng đánh ngược!") : perfect ? "Bắt trọn con sóng!" : "Đúng hết!";
  return (
    <div aria-live="polite" className="min-w-0 flex-1 motion-safe:animate-game-pop">
      <h2 className={cx("m-0 flex items-center gap-3 text-[21px] leading-tight font-bold tabular-nums", lost ? "text-verdict-rich" : "text-verdict-cheap")}>
        {title}<span className="inline-flex items-center gap-1 text-pos"><Sprout className="size-5" aria-hidden />+{fmtInt(gain)}</span>
      </h2>
      <p className="mt-1 mb-0 text-sm text-fg-2">{perfect ? "Bạn cắm cờ tốt ngang hệ thống:" : <>Hệ thống cắm {top.length} cờ này, được <span className="tabular-nums">+{fmtInt(max)}</span>:</>}</p>
      <ul className="m-0 grid list-none gap-0.5 p-0 text-[15px] leading-snug text-fg-2">
        {top.map((x) => (
          <li key={x.i} className="flex gap-2">
            {x.move > 0 ? <ArrowUp className="mt-0.5 size-[18px] shrink-0 text-verdict-cheap" aria-label="nổi" /> : <ArrowDown className="mt-0.5 size-[18px] shrink-0 text-verdict-rich" aria-label="chìm" />}
            <span><b className="text-fg">{stage.boats[x.i].name}:</b> {reasonOf(stage.boats[x.i], stage.push)}</span>
          </li>
        ))}
        {missed.map((f) => (
          <li key={f.i} className="flex gap-2">
            <Flag className="mt-0.5 size-[18px] shrink-0 text-muted" aria-label="cờ bạn đoán sai" />
            <span><b className="text-fg">{stage.boats[f.i].name}:</b> {reasonOf(stage.boats[f.i], stage.push)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
