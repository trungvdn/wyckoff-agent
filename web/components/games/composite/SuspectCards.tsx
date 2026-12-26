// Ba nến tình nghi phóng to (#103): cùng một thang giá và khối lượng để so được với nhau. Bước Spring có lựa chọn 3 là "Chưa có Spring".
// `waiting`: nến còn đang chạy, thẻ giữ chỗ nhưng chưa lộ nến nào bị nghi.
import { cx } from "@/components/ui/Card";
import { fmtChangePct, fmtDec1 } from "@/lib/format";
import { volumeRatio, type Case } from "@/lib/games/compositeCases";
import { SOLE } from "./art";

export function SuspectCards({ k, step, waiting, hidden, onPick }: { k: Case; step: number; waiting: boolean; hidden: boolean; onPick: (choice: number) => void }) {
  const { at } = k.steps[step], bars = k.bars, real = at.filter((i) => i >= 0);
  const tall = Math.max(...real.map((i) => bars[i].h - bars[i].l)), loud = Math.max(...real.map((i) => bars[i].v));
  return (
    <div role="group" aria-label="Ba lựa chọn" className={cx("col-start-1 row-start-1 grid grid-cols-3 gap-2", hidden && "invisible")}>
      {at.map((i, j) => (
        <button key={j} type="button" disabled={waiting} onClick={() => onPick(j)}
          className={cx("flex cursor-pointer flex-col items-center justify-center gap-1 rounded-[14px] border-2 border-line-strong bg-game-elev-1 px-1.5 pt-2.5 pb-3 text-center",
            "shadow-[0_6px_18px_var(--color-game-shadow),inset_0_-5px_0_var(--color-game-elev-3)] transition-[transform,border-color]",
            "hover:enabled:-translate-y-0.5 hover:enabled:border-game-composite active:enabled:translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-game-composite",
            "max-md:[@media(max-height:720px)]:justify-start disabled:cursor-default disabled:opacity-50 md:flex-row md:gap-4 md:px-4 md:pb-3.5 md:text-left")}>
          <span className={cx("contents", waiting && "[&>*]:invisible")}>
            {i < 0 ? (
              <svg viewBox="0 0 64 64" aria-hidden className="size-28 max-w-full flex-none md:size-21 max-md:[@media(max-height:720px)]:size-20">
                <path d={SOLE} transform="translate(12.5 4) scale(1.95)" fill="none" strokeWidth="1.2" strokeDasharray="2.6 2.2" className="stroke-muted" />
              </svg>
            ) : <BigCandle k={k} i={i} tall={tall} loud={loud} />}
            <span className="tabular-nums">
              <b className="block text-base leading-tight text-fg md:text-[19px]">
                {i < 0 ? "Chưa có Spring" : `Nến ${j + 1}`}
                <kbd aria-hidden className="ml-1.5 rounded-[5px] border border-line-strong px-1.5 align-[2px] font-sans text-[13px] font-semibold text-muted max-md:hidden">{j + 1}</kbd>
              </b>
              {i < 0 ? <small className="block text-[13px] leading-snug text-fg-2 md:text-[15px]">không nến nào đạt</small> : (
                <>
                  <small className="block text-[13px] leading-snug text-fg-2 md:text-[15px]">Giá {fmtChangePct((bars[i].c / bars[i - 1].c - 1) * 100)}</small>
                  <small className="block text-[13px] leading-snug text-fg-2 md:text-[15px]"><abbr title="Khối lượng" className="no-underline">KL</abbr> {fmtDec1(volumeRatio(bars, i))} lần <abbr title="trung bình 20 phiên trước" className="no-underline">TB</abbr></small>
                </>
              )}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

function BigCandle({ k, i, tall, loud }: { k: Case; i: number; tall: number; loud: number }) {
  const b = k.bars[i], y = (p: number) => 4 + ((b.h - p) / tall) * 56, v = (b.v / loud) * 56;
  return (
    <svg viewBox="0 0 64 64" aria-hidden className="size-28 max-w-full flex-none md:size-21 max-md:[@media(max-height:720px)]:size-20">
      <g className={b.c >= b.o ? "fill-pos stroke-pos" : "fill-neg stroke-neg"}>
        <path d={`M22 ${y(b.h)}V${y(b.l)}`} strokeWidth="2.5" />
        <rect x="13" y={y(Math.max(b.o, b.c))} width="18" height={Math.max(2.5, Math.abs(y(b.o) - y(b.c)))} rx="1.5" stroke="none" />
      </g>
      <rect x="43" y="4" width="10" height="56" rx="2" className="fill-game-elev-3" />
      <rect x="43" y={60 - v} width="10" height={v} rx="2" className="fill-muted" />
    </svg>
  );
}
