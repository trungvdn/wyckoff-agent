"use client";

// Tab Lịch kinh tế của Vĩ mô Thế giới V1.1: mặc định là sự kiện sắp tới; khoảng Đã công bố, Hôm nay, Tuần này, Sắp tới,
// Tùy chỉnh; lọc Quốc gia, Tác động, Nhóm sự kiện, Đã theo dõi. Giờ theo Việt Nam (server đổi từ giờ New York bằng
// zoneinfo), số ngày còn lại và đồng hồ đếm ngược đọc cùng một mốc (`at_local`). Số Thực tế, Kỳ trước theo từng chỉ số của
// lần công bố (`metrics`); chưa có nguồn dự báo nên không có cột Dự báo. "Theo dõi" chỉ đánh dấu trên trình duyệt này.
import { CalendarX2, RotateCcw } from "lucide-react";
import { useMemo, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDate } from "@/lib/format";
import { WATCH_KEY, useStoredList, worldPeriod, type WorldPick } from "@/lib/macroWorld";
import type { MacroCalendar, MacroCalendarEntry, MacroIndicator } from "@/lib/types";
import {
  Dots, EventDrawer, IMPACT, KIND, KIND_LABEL, WatchStar, actualValue, countdown, eventStatus, dayOf, keyOf, originText, previousText,
  useNow, weekday, type Kind,
} from "./worldEvents";
import { FilterGroup, FilterSheet, FilterTrigger } from "./FilterSheet";

type RangeKey = "past" | "today" | "week" | "next" | "custom";
const RANGES: { key: RangeKey; label: string }[] = [
  { key: "past", label: "Đã công bố" }, { key: "today", label: "Hôm nay" }, { key: "week", label: "Tuần này" },
  { key: "next", label: "Sắp tới" }, { key: "custom", label: "Tùy chỉnh" },
];
const RANGE_TITLE: Record<RangeKey, string> = {
  past: "Đã công bố", today: "Hôm nay", week: "Tuần này", next: "Sắp tới", custom: "Khoảng tùy chỉnh",
};

const iso = (t: Date) => t.toISOString().slice(0, 10);
function shift(day: string, n: number): string {
  const t = new Date(`${day}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return iso(t);
}
/** Thứ Hai của tuần chứa `day` (tuần Thứ Hai tới Chủ nhật). */
function monday(day: string): string {
  const wd = new Date(`${day}T00:00:00Z`).getUTCDay();
  return shift(day, -((wd + 6) % 7));
}

const SEL = "h-8 cursor-pointer rounded-md border border-line bg-sunken px-2 text-xs text-fg focus-visible:outline-2 focus-visible:outline-macro";

export function WorldCalendar({ cal, byKey, onPick, today, rid }: {
  cal: MacroCalendar; byKey: Map<string, MacroIndicator>; onPick: WorldPick; today: string; rid: string;
}) {
  const [range, setRange] = useState<RangeKey>("next");
  const [custom, setCustom] = useState({ start: shift(today, -7), end: shift(today, 30) });
  const [impact, setImpact] = useState<0 | 2 | 3>(0);
  const [kind, setKind] = useState<Kind | "all">("all");
  const [watchedOnly, setWatchedOnly] = useState(false);
  const [watch, setWatch] = useStoredList(WATCH_KEY, 100);
  const [open, setOpen] = useState<MacroCalendarEntry | null>(null);
  const [sheet, setSheet] = useState(false);
  const now = useNow();

  const all = useMemo(() => {
    const seen = new Set<string>();
    return [...cal.recent, ...cal.upcoming]
      .filter((e) => { const k = keyOf(e); if (seen.has(k)) return false; seen.add(k); return true; })
      .sort((a, b) => (a.at_local ?? dayOf(a)).localeCompare(b.at_local ?? dayOf(b)));
  }, [cal]);
  const upcomingKeys = useMemo(() => new Set(cal.upcoming.map(keyOf)), [cal.upcoming]);

  const [lo, hi] = useMemo((): [string, string] => {
    const mon = monday(today);
    switch (range) {
      case "past": return [shift(today, -cal.back), today];
      case "today": return [today, today];
      case "week": return [mon, shift(mon, 6)];
      case "custom": return [custom.start, custom.end];
      default: return [today, shift(today, cal.ahead)];
    }
  }, [range, today, custom, cal.back, cal.ahead]);

  const inRange = all.filter((e) => {
    const d = dayOf(e);
    if (d < lo || d > hi) return false;
    if (range === "past") return !upcomingKeys.has(keyOf(e));
    if (range === "next") return upcomingKeys.has(keyOf(e));
    return true;
  });
  const rows = inRange.filter((e) => (!impact || (IMPACT[e.item] ?? 1) >= impact) && (kind === "all" || KIND[e.item] === kind)
    && (!watchedOnly || watch.includes(keyOf(e))));
  const ordered = range === "past" ? [...rows].reverse() : rows;
  const days = [...new Set(ordered.map(dayOf))];
  const filtered = impact !== 0 || kind !== "all" || watchedOnly;
  const resetFilters = () => { setImpact(0); setKind("all"); setWatchedOnly(false); };

  // sự kiện kế tiếp: mốc giờ Việt Nam chưa qua theo đồng hồ người xem; trước khi gắn dùng ngày của server
  const nextEvent = cal.upcoming.find((e) => (now != null && e.at_local ? Date.parse(e.at_local) > now : true));
  const toggleWatch = (e: MacroCalendarEntry) => {
    const k = keyOf(e);
    setWatch(watch.includes(k) ? watch.filter((x) => x !== k) : [k, ...watch]);
  };
  const chip = (on: boolean) => cx(
    "inline-flex h-8 cursor-pointer items-center rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-macro",
    on ? "bg-raised text-fg ring-1 ring-line-strong" : "text-fg-2 hover:bg-raised hover:text-fg",
  );
  // ngày cuối của lịch phát hành FRED đã lấy về (họp FOMC chép từ lịch Fed, không tính)
  const fredDays = all.filter((e) => e.item !== "fomc" && !e.estimated).map((e) => e.date);
  const lastFrom = fredDays.length ? fredDays[fredDays.length - 1] : null;
  const watchCount = watch.filter((k) => all.some((e) => keyOf(e) === k)).length;

  const timeCell = (e: MacroCalendarEntry) => e.local_time ? (
    <span title={`Giờ gốc ${originText(e) ?? ""}`}
      className="font-mono text-sm text-fg tabular-nums underline decoration-line-strong decoration-dotted underline-offset-4">{e.local_time}</span>
  ) : <span className="text-xs text-muted" title="Cơ quan công bố chỉ cho biết ngày">Cả ngày</span>;

  const sub = (e: MacroCalendarEntry) =>
    e.period && e.freq !== "E" ? `Kỳ ${worldPeriod(e.period, e.freq)}` : e.item === "fomc" ? `Họp ${fmtDate(e.date).slice(0, 5)} giờ New York, công bố 14:00` : "";
  /** Dòng phụ dưới tên sự kiện: kỳ · tạm tính · kế tiếp · trạng thái, ngăn bằng dấu chấm giữa. */
  const subLine = (e: MacroCalendarEntry, isNext: boolean) => {
    const st = eventStatus(e);
    const parts: React.ReactNode[] = [
      sub(e) || null,
      e.estimated ? <span key="est" className="rounded border border-dashed border-line-strong px-1 leading-4">Tạm tính</span> : null,
      isNext ? <span key="next" className="font-medium text-macro">Kế tiếp</span> : null,
      st ? <span key="st" title={st.note} className={cx(st.note && "underline decoration-line-strong decoration-dotted underline-offset-2", st.label === "Chưa có số" ? "text-notice-warn" : "text-fg-2")}>{st.label}</span> : null,
    ].filter(Boolean);
    return parts.flatMap((x, i) => (i ? [<span key={`d${i}`} aria-hidden="true" className="text-faint">·</span>, x] : [x]));
  };

  const impactWord = { 0: "Mọi mức", 2: "Từ Vừa", 3: "Chỉ Cao" }[impact];
  const sheetCount = (impact !== 0 ? 1 : 0) + (kind !== "all" ? 1 : 0);
  const summary = ["Mỹ", impactWord, kind !== "all" ? KIND_LABEL[kind] : null].filter(Boolean).join(" · ");
  const countrySel = (
    <label className="flex items-center gap-1.5" title="Hiện chỉ có lịch của Mỹ">
      <span className="text-fg-2">Quốc gia</span>
      <select disabled value="us" className={cx(SEL, "cursor-default")}><option value="us">Mỹ</option></select>
    </label>
  );
  const impactSel = (
    <label className="flex items-center gap-1.5">
      <span className="text-fg-2">Tác động</span>
      <select value={impact} onChange={(e) => setImpact(Number(e.target.value) as 0 | 2 | 3)} className={SEL}>
        <option value={0}>Mọi mức</option><option value={2}>Từ Vừa</option><option value={3}>Chỉ Cao</option>
      </select>
    </label>
  );
  const kindSel = (
    <label className="flex items-center gap-1.5">
      <span className="text-fg-2">Nhóm sự kiện</span>
      <select value={kind} onChange={(e) => setKind(e.target.value as Kind | "all")} className={SEL}>
        <option value="all">Tất cả</option>
        {(Object.keys(KIND_LABEL) as Kind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
      </select>
    </label>
  );

  const emptyBox = (() => {
    if (!all.length) {
      return { title: "Chưa có lịch công bố", text: "Lịch hiện khi quản trị viên đồng bộ nguồn lịch FRED và lịch họp Fed." };
    }
    if (inRange.length && !rows.length) {
      return { title: "Bộ lọc đang ẩn mọi sự kiện", text: `Có ${inRange.length} sự kiện trong khoảng này nhưng không khớp bộ lọc.`, reset: true };
    }
    return { title: `Không có sự kiện ${RANGE_TITLE[range].toLowerCase()}`, text: range === "today" ? "Hôm nay không có lịch công bố của Mỹ." : "Không có sự kiện trong khoảng đã chọn." };
  })();

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 max-sm:gap-y-2">
        <div className="flex flex-col gap-1 max-sm:w-full">
          <h2 className="m-0 flex items-baseline justify-between gap-2 text-lg font-semibold text-fg">
            Lịch kinh tế<span className="text-xs font-medium text-fg-2 sm:hidden">GMT+7</span>
          </h2>
          <p className="m-0 text-[13px] text-fg-2 tabular-nums">
            {RANGE_TITLE[range]} · {lo === hi ? fmtDate(lo) : `${fmtDate(lo)} – ${fmtDate(hi)}`}<span className="max-sm:hidden"> · giờ Việt Nam (GMT+7)</span>
          </p>
        </div>
        {nextEvent && (
          <button type="button" onClick={() => setOpen(nextEvent)}
            aria-label={`Sự kiện kế tiếp trong toàn lịch: ${nextEvent.name}, ${weekday(dayOf(nextEvent))} ${fmtDate(dayOf(nextEvent))}${nextEvent.local_time ? ` lúc ${nextEvent.local_time} giờ Việt Nam` : ""}. Xem chi tiết`}
            className="flex min-w-0 cursor-pointer gap-x-5 gap-y-1 rounded-lg border border-line border-l-2 border-l-macro bg-surface px-4 py-2.5 text-left max-sm:grid max-sm:w-full max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:items-baseline max-sm:gap-x-3 max-sm:gap-y-0.5 max-sm:px-3 max-sm:py-2 sm:items-center transition-colors duration-150 hover:border-line-strong hover:border-l-macro hover:bg-raised/40 focus-visible:outline-2 focus-visible:outline-macro">
            {/* Điện thoại: hai dòng gọn: tên + mức tác động; ngày giờ + "Còn …" cùng hàng (logic đếm ngược giữ nguyên) */}
            <span className="flex min-w-0 flex-col gap-0.5 max-sm:contents">
              <span className="flex items-center gap-2 text-xs font-medium text-fg-2 max-sm:col-span-2">Sự kiện kế tiếp · toàn lịch <Dots level={IMPACT[nextEvent.item] ?? 1} /></span>
              <span className="truncate text-[15px] font-semibold text-fg max-sm:col-span-2 max-sm:text-sm">{nextEvent.name}</span>
              <span className="text-xs text-fg-2 tabular-nums">
                <span className="max-sm:hidden">{weekday(dayOf(nextEvent))}, </span>{fmtDate(dayOf(nextEvent))}{nextEvent.local_time ? ` · ${nextEvent.local_time}` : " · cả ngày"}<span className="max-sm:hidden">{nextEvent.local_time ? " GMT+7" : ""}</span>
                {nextEvent.estimated && <span className="ml-1.5 rounded border border-dashed border-line-strong px-1 text-muted">Tạm tính</span>}
              </span>
            </span>
            <span className="flex flex-col max-sm:flex-row max-sm:items-baseline max-sm:gap-1.5 sm:items-end">
              <span className="text-xs text-fg-2">Còn</span>
              <span className="font-mono text-xl font-semibold whitespace-nowrap text-fg tabular-nums max-sm:text-base sm:min-w-[13ch] sm:text-right" aria-live="off">
                {now != null && nextEvent.at_local ? countdown(Date.parse(nextEvent.at_local) - now) : nextEvent.days != null ? `${nextEvent.days} ngày` : "—"}
              </span>
            </span>
          </button>
        )}
      </div>

      {/* xl: khoảng ngày và bộ lọc chung một hàng (thanh công cụ thấp hơn); hẹp hơn thì hai hàng */}
      <div className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-3 max-md:p-2 xl:flex-row xl:items-center xl:justify-between xl:gap-4 xl:py-2">
        <div className="flex flex-wrap items-center gap-2">
          <span role="group" aria-label="Khoảng ngày" className="flex gap-0.5 max-md:-mx-1 max-md:w-[calc(100%+0.5rem)] max-md:overflow-x-auto max-md:px-1 max-md:[scrollbar-width:none] md:flex-wrap">
            {RANGES.map((r) => <button key={r.key} type="button" aria-pressed={range === r.key} className={chip(range === r.key)} onClick={() => setRange(r.key)}>{r.label}</button>)}
          </span>
          {range === "custom" && (
            <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
              <label htmlFor={`${rid}-cal-from`} className="sr-only">Từ ngày</label>
              <input id={`${rid}-cal-from`} type="date" value={custom.start} max={custom.end}
                onChange={(e) => e.target.value && setCustom({ ...custom, start: e.target.value })}
                className="h-8 rounded-md border border-line bg-sunken px-2 font-mono text-xs text-fg tabular-nums" />
              –
              <label htmlFor={`${rid}-cal-to`} className="sr-only">Đến ngày</label>
              <input id={`${rid}-cal-to`} type="date" value={custom.end} min={custom.start}
                onChange={(e) => e.target.value && setCustom({ ...custom, end: e.target.value })}
                className="h-8 rounded-md border border-line bg-sunken px-2 font-mono text-xs text-fg tabular-nums" />
            </span>
          )}
        </div>
        {/* Màn rộng: Quốc gia, Tác động, Nhóm sự kiện, Đã theo dõi trên một hàng. Điện thoại: nút Bộ lọc + tóm tắt bộ lọc
            đang dùng, Đã theo dõi giữ ngoài; ba ô chọn vào ngăn bộ lọc (cùng state). */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-2 text-xs text-fg-2 max-md:flex-nowrap max-md:gap-x-2 xl:border-t-0 xl:border-l xl:pt-0 xl:pl-4">
          <FilterTrigger count={sheetCount} onOpen={() => setSheet(true)} className="h-8" />
          <span className="min-w-0 flex-1 truncate text-xs text-fg-2 md:hidden">{summary}</span>
          <span className="contents max-md:hidden">{countrySel}{impactSel}{kindSel}</span>
          <button type="button" role="switch" aria-checked={watchedOnly} onClick={() => setWatchedOnly(!watchedOnly)}
            className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-2 rounded-md px-1 text-xs text-fg-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-macro">
            <span aria-hidden="true" className={cx("relative inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors duration-150", watchedOnly ? "bg-macro" : "bg-line-strong")}>
              <span className={cx("size-3 rounded-full bg-fg transition-transform duration-150 motion-reduce:transition-none", watchedOnly && "translate-x-3")} />
            </span>
            Đã theo dõi <span className="font-mono text-muted tabular-nums">{watchCount}</span>
          </button>
          {filtered && (
            <button type="button" onClick={resetFilters} className="ml-auto inline-flex h-8 cursor-pointer items-center gap-1 rounded-md px-2 text-xs text-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-macro max-md:hidden">
              <RotateCcw aria-hidden="true" className="size-3.5" />Bỏ lọc
            </button>
          )}
        </div>
      </div>
      <FilterSheet open={sheet} onClose={() => setSheet(false)} count={sheetCount} result={`${rows.length} sự kiện`} onReset={filtered ? resetFilters : null}>
        <FilterGroup label="Quốc gia">{countrySel}</FilterGroup>
        <FilterGroup label="Mức tác động">{impactSel}</FilterGroup>
        <FilterGroup label="Nhóm sự kiện">{kindSel}</FilterGroup>
      </FilterSheet>

      {rows.length === 0 ? (
        <div role="status" className="flex min-h-48 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line px-4 text-center">
          <CalendarX2 aria-hidden="true" className="size-6 text-faint" />
          <p className="m-0 text-sm font-medium text-fg">{emptyBox.title}</p>
          <p className="m-0 text-[13px] text-muted">{emptyBox.text}</p>
          {nextEvent && !emptyBox.reset && (
            <p className="m-0 text-[13px] text-fg-2 tabular-nums">Sự kiện kế tiếp: {nextEvent.name}, {weekday(dayOf(nextEvent))} {fmtDate(dayOf(nextEvent))}{nextEvent.local_time ? ` lúc ${nextEvent.local_time}` : ""}.</p>
          )}
          <span className="flex flex-wrap justify-center gap-2 pt-1">
            {emptyBox.reset && <button type="button" onClick={resetFilters} className="inline-flex h-8 cursor-pointer items-center rounded-md border border-line-strong px-3 text-xs font-medium text-fg-2 hover:text-fg">Bỏ lọc</button>}
            {all.length > 0 && range !== "next" && <button type="button" onClick={() => setRange("next")} className="inline-flex h-8 cursor-pointer items-center rounded-md border border-line-strong px-3 text-xs font-medium text-fg-2 hover:text-fg">Xem sự kiện sắp tới</button>}
          </span>
        </div>
      ) : (
        <div className="scroll-thin overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="hidden w-full min-w-[760px] table-fixed border-collapse text-sm tabular-nums md:table">
            <caption className="sr-only">Lịch kinh tế Mỹ theo giờ Việt Nam</caption>
            <colgroup>
              {/* cột Sự kiện co giãn; cột số rộng cố định, sát nhau để không có khoảng trống lớn giữa Thực tế và Kỳ trước */}
              <col className="w-[80px]" /><col className="w-[80px]" /><col /><col className="w-[120px]" />
              <col className="w-[200px] max-xl:w-[150px]" /><col className="w-[120px]" /><col className="w-[120px]" /><col className="w-[48px]" />
            </colgroup>
            <thead className="bg-sunken text-left text-xs text-fg-2">
              <tr>
                <th scope="col" className="py-2 pl-4 font-medium">Giờ VN</th>
                <th scope="col" className="py-2 font-medium">Quốc gia</th>
                <th scope="col" className="py-2 font-medium">Sự kiện</th>
                <th scope="col" className="py-2 font-medium">Tác động</th>
                <th scope="col" className="py-2 font-medium">Nhóm</th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">Thực tế</th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">Kỳ trước</th>
                <th scope="col" className="py-2 pr-3 text-center font-medium"><span className="sr-only">Theo dõi</span></th>
              </tr>
            </thead>
            {days.map((day) => {
              const items = ordered.filter((e) => dayOf(e) === day);
              const when = day < today ? "past" : day === today ? "today" : "future";
              return (
                <tbody key={day} aria-label={`${weekday(day)}, ${fmtDate(day)}`}>
                  <tr className="border-t border-line">
                    <th colSpan={8} scope="colgroup" className={cx("bg-sunken/60 py-1.5 pl-4 text-left text-xs font-semibold tabular-nums", when === "past" ? "text-muted" : "text-fg")}>
                      {weekday(day)}, {fmtDate(day)}
                      {when === "today" && <span className="ml-2 rounded bg-macro/15 px-1.5 py-0.5 text-xs font-semibold text-macro">Hôm nay</span>}
                    </th>
                  </tr>
                  {items.map((e) => {
                    const a = actualValue(e);
                    const isNext = nextEvent && keyOf(nextEvent) === keyOf(e);
                    return (
                      <tr key={keyOf(e)} onClick={() => setOpen(e)}
                        className={cx("cursor-pointer border-t border-line transition-colors duration-150 hover:bg-raised/60", isNext && "bg-macro/8 shadow-[inset_2px_0_0_var(--color-macro)]")}>
                        <td className="py-2.5 pl-4">{timeCell(e)}</td>
                        <td className="py-2.5 text-xs text-fg-2">Mỹ</td>
                        <td className="py-2.5 pr-3">
                          <button type="button" onClick={(ev) => { ev.stopPropagation(); setOpen(e); }}
                            className="flex w-full cursor-pointer flex-col items-start text-left focus-visible:outline-2 focus-visible:outline-macro">
                            <span className={cx("max-w-full truncate font-medium", when === "past" ? "text-fg-2" : "text-fg")}>{e.name}</span>
                            <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted">
                              {subLine(e, !!isNext)}
                            </span>
                          </button>
                        </td>
                        <td className="py-2.5"><Dots level={IMPACT[e.item] ?? 1} /></td>
                        <td className="py-2.5 text-xs text-fg-2">{KIND_LABEL[KIND[e.item]] ?? "—"}</td>
                        <td className="py-2.5 pr-4 text-right font-mono" title={a.note}>
                          <span className={a.text === "—" ? "text-faint" : "font-medium text-fg"}>{a.text}</span>
                        </td>
                        <td className="py-2.5 pr-4 text-right font-mono text-fg-2">{previousText(e)}</td>
                        <td className="py-2.5 pr-3 text-center"><WatchStar on={watch.includes(keyOf(e))} name={e.name} onToggle={() => toggleWatch(e)} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              );
            })}
          </table>
          <div className="md:hidden">
            {days.map((day) => {
              const items = ordered.filter((e) => dayOf(e) === day);
              return (
                <section key={day} aria-label={`${weekday(day)}, ${fmtDate(day)}`}>
                  <h3 className="m-0 border-t border-line bg-sunken/60 px-3 py-1.5 text-xs font-semibold text-fg tabular-nums first:border-t-0">
                    {weekday(day)}, {fmtDate(day)}{day === today && <span className="ml-2 rounded bg-macro/15 px-1.5 py-0.5 font-semibold text-macro">Hôm nay</span>}
                  </h3>
                  <ul className="m-0 flex list-none flex-col p-0">
                    {items.map((e) => {
                      const a = actualValue(e);
                      const st = eventStatus(e);
                      return (
                        <li key={keyOf(e)} className="flex items-center gap-2 border-t border-line px-3 py-2.5">
                          <button type="button" onClick={() => setOpen(e)} className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 text-left">
                            <span className="w-12 shrink-0 pt-0.5">{timeCell(e)}</span>
                            <span className="flex min-w-0 flex-1 flex-col gap-1">
                              <span className="text-sm font-medium text-fg">{e.name}</span>
                              <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted tabular-nums">
                                <Dots level={IMPACT[e.item] ?? 1} />
                                {e.estimated && <span className="rounded border border-dashed border-line-strong px-1">Tạm tính</span>}
                                {st && <span className="text-fg-2">{st.label}</span>}
                                {a.text !== "—" && <span>Thực tế <span className="font-mono text-fg-2">{a.text}</span></span>}
                                <span>Kỳ trước <span className="font-mono text-fg-2">{previousText(e)}</span></span>
                              </span>
                            </span>
                          </button>
                          <WatchStar on={watch.includes(keyOf(e))} name={e.name} onToggle={() => toggleWatch(e)} />
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        </div>
      )}
      <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-xs text-muted">
        <li>Giờ theo lịch cơ quan Mỹ (CPI, việc làm, PCE, GDP 08:30; quyết định FOMC 14:00 giờ New York), đổi sang giờ Việt Nam theo giờ mùa hè, mùa đông của Mỹ. Rê chuột lên giờ để xem giờ gốc.</li>
        <li>Lịch phát hành FRED hiện có tới {lastFrom ? fmtDate(lastFrom) : "—"}. Chưa có nguồn dự báo đáng tin cậy nên không hiện cột Dự báo. Theo dõi chỉ lưu trên trình duyệt này, không gửi nhắc nhở.</li>
      </ul>
      <EventDrawer e={open} byKey={byKey} onClose={() => setOpen(null)} onPick={onPick} />
    </div>
  );
}
