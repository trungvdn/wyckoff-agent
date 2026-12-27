// Hai thẻ cuối trang Giải tháng: thưởng gói dịch vụ và lịch thi đấu (phiên đã qua, phiên khóa bảng).
import { ChevronRight, LockKeyhole } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { fmtDateShort, fmtInt } from "@/lib/format";
import type { ContestOverviewItem, ContestPrize } from "@/lib/types";
import { monthPanel, monthTitle } from "../contestUi";

const TONE = ["text-medal-gold", "text-medal-silver", "text-medal-bronze", "text-pos"];
const card = cx(monthPanel, "min-w-0 p-3.5 sm:px-6 sm:py-[21px]");

function Medal({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 36 40" className={cx("h-[38px] w-[33px] flex-none", className)} fill="currentColor" aria-hidden="true">
      <path d="M5 1h9l8 13H12zm26 0H21l-8 13h10z" opacity=".65" />
      <circle cx="18" cy="24" r="14" fillOpacity=".12" stroke="currentColor" />
      <circle cx="18" cy="24" r="11" fill="none" stroke="currentColor" strokeDasharray="1 1.5" />
      <path d="M18 16l2 5 6 1-4 4 1 5-5-3-5 3 1-5-4-4 6-1Z" />
    </svg>
  );
}

function Prizes({ prizes, onRules }: { prizes: ContestPrize[]; onRules: () => void }) {
  return (
    <section aria-labelledby="month-prizes-h" className={card}>
      <div className="flex min-h-7 flex-wrap items-center justify-between gap-x-2">
        <h3 id="month-prizes-h" className={monthTitle}>Thưởng gói dịch vụ</h3>
        <button type="button" aria-haspopup="dialog" onClick={onRules}
          className="-my-2 inline-flex h-10 cursor-pointer items-center gap-1 text-xs font-medium whitespace-nowrap text-pos hover:text-pos-hover focus-visible:outline-2 focus-visible:outline-pos sm:text-[13px]">
          Điều kiện nhận giải<ChevronRight className="size-[15px]" strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
      <ul className="m-0 mt-[22px] grid list-none grid-cols-2 gap-3.5 p-0 sm:grid-cols-4 sm:gap-2.5">
        {prizes.map((p, i) => (
          <li key={p.label} className="flex min-w-0 items-center gap-2.5">
            <Medal className={cx(TONE[Math.min(i, TONE.length - 1)], "lg:max-xl:hidden")} />
            <div className="min-w-0">
              <p className="m-0 text-xs text-muted sm:text-[13px]">{p.label}</p>
              <p className="m-0 text-sm font-semibold whitespace-nowrap tabular-nums sm:text-base">{fmtInt(p.days)} ngày</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** `freezeDay`: phiên đầu của khoảng khóa bảng; chưa có lịch phiên thì chỉ ghi số phiên */
function Schedule({ c, freeze, freezeDay }: { c: ContestOverviewItem; freeze: number; freezeDay: string | null }) {
  const lock = c.sessions - freeze;
  return (
    <section aria-labelledby={`schedule-${c.code}`} className={card}>
      <div className="flex min-h-7 items-center justify-between gap-2">
        <h3 id={`schedule-${c.code}`} className={monthTitle}>Lịch thi đấu</h3>
        <span className="text-[11px] text-muted tabular-nums sm:text-[13px]">Đã qua {fmtInt(c.sessions_done)} / {fmtInt(c.sessions)} phiên</span>
      </div>
      <div className="mt-[23px] mb-3 flex gap-[3px] sm:gap-1" aria-hidden="true">
        {Array.from({ length: c.sessions }, (_, i) => (
          <span key={i} className={cx("h-[15px] flex-1 rounded-[2px]", i < c.sessions_done ? "bg-pos"
            : i >= lock ? "bg-[repeating-linear-gradient(120deg,var(--color-muted)_0_1px,var(--color-line)_1px_4px)]" : "bg-line-strong")} />
        ))}
      </div>
      <div className="flex items-center justify-between gap-2 text-[11px] text-muted tabular-nums sm:text-[13px]">
        <span>{fmtDateShort(c.start_day)}</span>
        {freeze > 0 && (
          <span className="flex items-center gap-2"><LockKeyhole className="size-[17px] flex-none" strokeWidth={1.8} aria-hidden="true" />
            {freezeDay ? `Khóa bảng từ ${fmtDateShort(freezeDay)}` : `Khóa bảng ${fmtInt(freeze)} phiên cuối`}</span>
        )}
        <span>{fmtDateShort(c.end_day)}</span>
      </div>
    </section>
  );
}

export function MonthFoot({ c, prizes, freeze, freezeDay, onRules }: {
  c: ContestOverviewItem; prizes: ContestPrize[]; freeze: number; freezeDay: string | null; onRules: () => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1.14fr)_minmax(0,1fr)]">
      <Prizes prizes={prizes} onRules={onRules} />
      <Schedule c={c} freeze={freeze} freezeDay={freezeDay} />
    </div>
  );
}
