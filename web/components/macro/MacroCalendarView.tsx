"use client";

// Tab Lịch công bố của trang Vĩ mô (#83): bảng lịch kinh tế hai phần (sắp công bố, vừa công bố) với ô ngày, tên chỉ số và
// kỳ, vạch mức chú ý, ô số liệu (đã công bố: giá trị và thay đổi tô theo dấu; sắp tới: số ngày còn lại). Bộ lọc nhanh
// theo mức chú ý và nhóm chỉ số. Không có số dự báo; dòng có biểu đồ trên trang thì bấm để xem.
import { useState } from "react";
import { Card, cx } from "@/components/ui/Card";
import { fmtDate } from "@/lib/format";
import { macroChange, macroGroup, macroImpact, macroPeriodLong, macroValue } from "@/lib/macro";
import type { MacroCalendar, MacroCalendarEntry } from "@/lib/types";
import { changeTone, DateTile, ImpactMeter } from "./MacroBits";
import { Segmented } from "./Segmented";

type Filter = "all" | "high" | "rates" | "growth";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Tất cả" },
  { key: "high", label: "Tác động cao" },
  { key: "rates", label: "Tiền tệ & Tỷ giá" },
  { key: "growth", label: "Tăng trưởng & Lạm phát" },
];

const keep = (f: Filter) => (e: MacroCalendarEntry) =>
  f === "all" ? true : f === "high" ? macroImpact(e.item) === 3 : macroGroup(e.item) === f;

/** Kỳ của dòng lịch: "Tháng 11/2026", "Quý IV/2026"; họp FOMC không có kỳ. */
function entryPeriod(e: MacroCalendarEntry): string | null {
  if (!e.period || e.freq === "E") return null;
  return macroPeriodLong(e.period, e.freq);
}

/** Ô số liệu cuối dòng: số đã công bố và thay đổi, hoặc trạng thái (chưa có số, đã họp, còn N ngày). */
function ValuePill({ e }: { e: MacroCalendarEntry }) {
  if (e.status === "published" && e.unit) {
    return (
      <span className="flex min-w-24 flex-col items-end gap-0.5 rounded-md border border-line bg-sunken px-2.5 py-1 text-right">
        <span className="font-mono text-sm font-semibold whitespace-nowrap text-fg tabular-nums">{macroValue(e.value, e.unit)}</span>
        {e.change_kind && (
          <span className={cx("font-mono text-[11px] whitespace-nowrap tabular-nums", changeTone(e.change))}>
            {e.change === 0 ? "Đi ngang" : macroChange(e.change, e.change_kind, e.unit)}
          </span>
        )}
      </span>
    );
  }
  const text = e.status === "missing" ? "Chưa có số" : e.status === "held" ? "Đã họp" : e.days === 0 ? "Hôm nay" : e.days != null ? `còn ${e.days} ngày` : "";
  return (
    <span className={cx(
      "inline-flex h-7 min-w-24 items-center justify-center rounded-md border px-2.5 text-xs whitespace-nowrap tabular-nums",
      e.days === 0 ? "border-macro/60 bg-macro/10 font-semibold text-macro" : "border-line text-muted",
    )}>
      {text}
    </span>
  );
}

function CalendarRow({ e, onPick }: { e: MacroCalendarEntry; onPick?: () => void }) {
  const period = entryPeriod(e);
  const label = [e.name, period && period.toLowerCase()].filter(Boolean).join(" ");
  const level = macroImpact(e.item);
  const body = (
    <>
      <DateTile date={e.date} today={e.days === 0} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="text-sm font-medium text-fg">{e.name}</span>
          {period && <span className="text-xs text-muted tabular-nums">{period}</span>}
        </span>
        {e.note && <span className="text-xs text-fg-2">{e.note}</span>}
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-faint">
          <span>
            {e.source} · {e.status === "published"
              ? (e.estimated ? "Ngày công bố ước tính" : "Đã công bố")
              : e.estimated ? "Dự kiến khoảng" : "Lịch chính thức"}
          </span>
          <span className="sm:hidden"><ImpactMeter level={level} showLabel /></span>
        </span>
      </span>
      <span className="hidden w-28 shrink-0 sm:block"><ImpactMeter level={level} showLabel /></span>
      <span className="shrink-0"><ValuePill e={e} /></span>
    </>
  );
  const row = "flex w-full items-center gap-3 px-3 py-2.5 text-left";
  return (
    <li className="border-b border-line last:border-b-0">
      {onPick ? (
        <button type="button" onClick={onPick} aria-label={`${label}, ngày ${fmtDate(e.date)}: xem biểu đồ`}
          className={cx(row, "cursor-pointer transition-colors hover:bg-raised/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-macro")}>
          {body}
        </button>
      ) : (
        <div className={row}>{body}</div>
      )}
    </li>
  );
}

/** `rid`: tiền tố id, hai trang Vĩ mô Việt Nam, Thế giới cùng sống trên một trang. */
export function CalendarBlock({ cal, cards, onPick, rid }: { cal: MacroCalendar; cards: Set<string>; onPick: (key: string) => void; rid: string }) {
  const [filter, setFilter] = useState<Filter>("all");
  const pickFor = (e: MacroCalendarEntry) => (e.card && cards.has(e.card) ? () => onPick(e.card as string) : undefined);
  const list = (id: string, title: string, all: MacroCalendarEntry[], empty: string) => {
    const items = all.filter(keep(filter));
    return (
      <section aria-labelledby={id} className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-line">
        <div className="flex items-baseline justify-between gap-3 border-b border-line bg-sunken px-3 py-2.5">
          <h3 id={id} className="m-0 text-sm font-semibold text-fg">{title}</h3>
          <span className="text-xs text-muted tabular-nums">{items.length} kỳ</span>
        </div>
        {items.length ? (
          <ul className="m-0 list-none p-0">
            {items.map((e) => <CalendarRow key={`${e.item}-${e.date}-${e.status ?? "up"}`} e={e} onPick={pickFor(e)} />)}
          </ul>
        ) : (
          <p className="m-0 px-3 py-6 text-center text-sm text-muted">
            {all.length ? "Không có kỳ nào thuộc bộ lọc này. Chọn “Tất cả” để xem đủ lịch." : empty}
          </p>
        )}
      </section>
    );
  };
  return (
    <Card labelledBy={`${rid}-calendar-h`} className="gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id={`${rid}-calendar-h`} className="m-0 text-base font-semibold">Lịch công bố</h2>
          <span className="text-xs text-muted">Ngày &ldquo;dự kiến khoảng&rdquo; ước tính theo lịch quen thuộc của cơ quan công bố</span>
        </div>
        <div className="-mx-1 max-w-full overflow-x-auto px-1 [scrollbar-width:none]">
          <Segmented id={`${rid}-cal-filter`} label="Lọc lịch công bố" size="sm" value={filter} onChange={setFilter} items={FILTERS} />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 wide:grid-cols-2">
        {list(`${rid}-cal-up`, `Sắp công bố (${cal.ahead} ngày tới)`, cal.upcoming, "Không có kỳ nào sắp công bố.")}
        {list(`${rid}-cal-recent`, `Vừa công bố (${cal.back} ngày qua)`, cal.recent, "Không có số mới.")}
      </div>
      <p className="m-0 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
        <span>Mức chú ý xếp theo loại số liệu:</span>
        <ImpactMeter level={3} showLabel />
        <ImpactMeter level={2} showLabel />
        <ImpactMeter level={1} showLabel />
      </p>
    </Card>
  );
}
