// Năm kết luận (#103), giống nhau và cùng chỗ ở mọi vụ nên câu chữ không gợi đáp án; kèm kính lúp và tạm dừng.
import { Pause, Play, Search } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import { VERDICT } from "@/lib/games/redflag";
import { KINDS, LENS_COST, type CaseKind } from "@/lib/games/redflagCases";
import { KindIcon } from "./art";
import { GHOST } from "./styles";

export function VerdictPanel({ ready, paused, lensUsed, lensStock, onChoose, onLens, onPause }: {
  /** Đã ghim đủ hai dòng */
  ready: boolean;
  paused: boolean;
  lensUsed: boolean;
  /** Kính lúp trong kho đổi ở Sảnh: dùng không trừ điểm */
  lensStock: number;
  onChoose: (kind: CaseKind) => void;
  onLens: () => void;
  onPause: () => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div role="group" aria-label="Kết luận" className="grid grid-cols-2 gap-2">
        {KINDS.map((k, i) => (
          <button key={k} type="button" disabled={!ready || paused} aria-keyshortcuts={String(i + 1)} onClick={() => onChoose(k)}
            className={cx("flex min-h-14 cursor-pointer items-center gap-2.5 rounded-xl border border-line-strong bg-game-elev-2 px-3 py-1.5 text-left text-sm leading-tight font-semibold text-fg transition-[border-color,opacity,transform] sm:text-[15px]",
              "hover:enabled:border-game-redflag active:enabled:translate-y-0.5 focus-visible:outline-2 focus-visible:outline-game-redflag disabled:cursor-default disabled:opacity-50", k === "clean" && "col-span-2")}>
            <KindIcon kind={k} className="size-[26px] shrink-0 text-game-redflag" />{VERDICT[k].label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 pr-support lg:pr-0">
        <button type="button" disabled={lensUsed || paused} onClick={onLens} aria-keyshortcuts="K" className={GHOST}>
          <Search className="size-4" aria-hidden />{lensStock > 0 ? `Kính lúp, còn ${fmtInt(lensStock)}` : `Kính lúp, trừ ${LENS_COST}`}
        </button>
        <button type="button" onClick={onPause} aria-keyshortcuts="P" className={GHOST}>
          {paused ? <><Play className="size-4" aria-hidden />Tiếp tục</> : <><Pause className="size-4" aria-hidden />Tạm dừng</>}
        </button>
      </div>
    </div>
  );
}
