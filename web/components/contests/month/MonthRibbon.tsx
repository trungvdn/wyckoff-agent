// Dải bốn số của mình dưới banner, theo phiên đang xem ở Đường đua: hạng, ROI, khoảng cách tới Top 3, phiên có lệnh khớp.
import type { ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { topGap, type MonthRow } from "@/lib/contestMonth";
import { fmtDec2, fmtInt, fmtPct2 } from "@/lib/format";
import type { ContestSessionWarning, RaceMine } from "@/lib/types";
import { roiTone } from "../contestUi";
import { Crest } from "./Crest";

const Unit = ({ children }: { children: ReactNode }) => <span className="ml-1 text-[13px] font-normal tracking-normal text-muted max-sm:text-[11px]">{children}</span>;
const Note = ({ children, className }: { children: ReactNode; className: string }) => <span className={cx("ml-2 text-xs font-medium tracking-normal max-sm:ml-1.5 max-sm:text-[11px] lg:text-[13px]", className)}>{children}</span>;

function Stat({ label, children, crest }: { label: string; children: ReactNode; crest?: ReactNode }) {
  return (
    <li className="flex min-w-0 items-center gap-3.5 border-line px-3.5 py-3 max-md:nth-[n+3]:border-t max-md:even:border-l md:border-l md:px-[7%] md:py-0 md:first:border-l-0">
      {crest}
      <div className="min-w-0">
        <p className="m-0 text-xs text-muted lg:text-[13px]">{label}</p>
        <p className="m-0 mt-0.5 text-lg leading-snug font-semibold tracking-tight whitespace-nowrap tabular-nums lg:text-[21px]">{children}</p>
      </div>
    </li>
  );
}

/** `mine`: số của mình ở phiên đang xem; `rows`: bảng công khai cùng phiên (khi đóng băng là phiên công khai cuối) */
export function MonthRibbon({ mine, rows, entrants, need, warning }: {
  mine: RaceMine | null; rows: MonthRow[]; entrants: number; need: number; warning: ContestSessionWarning | null | undefined;
}) {
  const hidden = mine != null && mine.rank == null;
  const rank = mine?.rank ?? rows.find((x) => x.r.you)?.p.rank;
  const moved = hidden ? 0 : mine?.moved ?? 0;
  const gap = topGap(rows);
  const active = mine?.active ?? 0;
  const late = warning && (!warning.reachable || warning.sessions_left === 0);
  return (
    <ul aria-label="Vị trí của bạn" className="m-0 grid list-none grid-cols-2 border-t border-line bg-surface p-0 md:grid-cols-[1fr_.9fr_1.05fr_1.3fr] md:py-[17px]">
      <Stat label={hidden ? "Hạng trước đóng băng" : "Hạng của bạn"} crest={<Crest emblem={3} tone="you" className="h-[46px] w-[42px] max-lg:hidden" />}>
        {fmtInt(rank)}{rank != null && <Unit>/ {fmtInt(entrants)}</Unit>}
        {moved !== 0 && <Note className={moved > 0 ? "text-pos" : "text-neg"}>{moved > 0 ? "↑" : "↓"} {fmtInt(Math.abs(moved))} bậc</Note>}
      </Stat>
      <Stat label="ROI của bạn"><span className={roiTone(mine?.roi_pct)}>{fmtPct2(mine?.roi_pct)}</span></Stat>
      <Stat label={gap?.inside && !hidden ? "Hơn hạng 4" : "Đến Top 3"}>
        {hidden ? "Chờ công bố" : <>{fmtDec2(gap?.gap)}{gap?.gap != null && <Unit>điểm %</Unit>}</>}
      </Stat>
      <Stat label="Phiên có lệnh khớp">
        {fmtInt(Math.min(active, need))}<Unit>/ {fmtInt(need)}</Unit>
        {active >= need ? <Note className="text-pos">Đã đủ</Note>
          : <Note className="text-medal-gold-fg">{late ? "Không còn kịp" : `Thiếu ${fmtInt(need - active)} phiên`}</Note>}
      </Stat>
    </ul>
  );
}
