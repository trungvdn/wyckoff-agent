// Ba người dân và thước chín mức của Thống Đốc Ngân Hàng (#103): ô xanh ở giữa là yên, hai đầu đỏ là sắp nổi giận. Vạch đứt là
// chỗ việc làm, giá cả sẽ trôi tới ở quý sau vì lãi suất đang gạt. Đang chọn người để trấn an thì chạm được cả cột.
import { cx } from "@/components/ui/Card";
import { PEOPLE, moodOf } from "@/lib/games/governor";
import { EDGE, isCalm, type Levels } from "@/lib/games/governorEvents";
import { Citizen } from "./Citizen";

const CELLS = [-4, -3, -2, -1, 0, 1, 2, 3, 4];
/** Quân cờ rộng đúng một ô: dời mỗi mức bằng bề rộng của nó cộng khe 3px */
const at = (x: number) => ({ transform: `translateX(calc(${Math.max(-EDGE, Math.min(EDGE, x)) + EDGE} * (100% + 3px)))` });

export function PeopleRow({ levels, notch, jolt, picking, canPick, onPick }: {
  levels: Levels;
  /** Nấc lãi suất đang gạt: vẽ vạch ngấm quý sau, 0 là không vẽ */
  notch: number;
  /** Ai vừa trúng tin quý này */
  jolt: Levels | null;
  picking: boolean;
  canPick: (i: number) => boolean;
  onPick: (i: number) => void;
}) {
  return (
    <div className="grid flex-1 grid-cols-1 divide-line max-lg:divide-y lg:grid-cols-3 lg:divide-x">
      {PEOPLE.map((p, i) => {
        const x = levels[i];
        const mood = moodOf(i, x);
        const open = picking && canPick(i);
        const ghost = i < 2 && notch !== 0;
        return (
          <button key={p.name} type="button" disabled={!open} onClick={() => onPick(i)} aria-label={`${open ? "Trấn an " : ""}${p.name}, ${p.metric}: ${mood.text}`}
            className={cx("grid w-full grid-cols-[62px_minmax(0,1fr)] items-center gap-x-3 px-3.5 py-2 text-left transition-colors lg:grid-cols-1 lg:content-evenly lg:justify-items-center lg:gap-y-2 lg:px-4 lg:py-3 lg:text-center",
              open ? "cursor-pointer bg-medal-gold/15 ring-2 ring-medal-gold ring-inset" : "cursor-default")}>
            <span className={cx("row-span-2 block lg:row-span-1 lg:w-full", !!jolt?.[i] && "motion-safe:animate-game-nudge")}>
              <Citizen who={i} level={x} className="mx-auto block w-full lg:max-w-[150px]" />
            </span>
            <span className="flex items-baseline justify-between gap-2 lg:flex-col lg:items-center lg:gap-0.5">
              <span className="text-[15px] leading-tight font-bold text-fg lg:text-lg">{p.name}<small className="ml-1.5 text-[13px] font-medium text-muted lg:ml-0 lg:block lg:text-sm">{p.metric}</small></span>
              <span className={cx("text-right text-sm leading-tight font-semibold lg:text-center lg:text-base", mood.tone)}>{mood.text}</span>
            </span>
            <span className="block w-full lg:max-w-[250px]">
              <span className="relative grid grid-cols-9 gap-[3px] py-1 lg:py-1.5">
                {CELLS.map((c) => <span key={c} className={cx("h-[18px] rounded-[5px] lg:h-[22px]", isCalm(c) ? "bg-gov-cell-calm" : Math.abs(c) === EDGE ? "bg-gov-cell-edge" : "bg-gov-cell-warn")} />)}
                <span className={cx("absolute inset-y-0 left-0 w-[calc((100%-24px)/9)] p-[2px] transition-[transform,opacity] duration-500", !ghost && "opacity-0")} style={at(x - (ghost ? notch : 0))}>
                  <span className="block size-full rounded-md border-2 border-dashed border-verdict-fair" />
                </span>
                <span className="absolute inset-y-0 left-0 w-[calc((100%-24px)/9)] px-[2px] transition-transform duration-500 ease-[cubic-bezier(0.3,1.5,0.5,1)]" style={at(x)}>
                  <span className="block size-full rounded-md bg-fg shadow-[0_3px_8px_var(--color-game-shadow)]" />
                </span>
              </span>
              <span className="flex justify-between text-xs leading-tight text-muted"><span>{p.low}</span><span>{p.high}</span></span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
