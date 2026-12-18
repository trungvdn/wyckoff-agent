"use client";

// Tab Lịch công bố của Vĩ mô Thế giới V1.0: lịch kinh tế toàn chiều ngang theo giờ Việt Nam (server đổi từ giờ New York
// bằng zoneinfo, đúng giờ mùa hè), nhóm theo ngày, sự kiện kế tiếp có đồng hồ đếm ngược. Thực tế và Kỳ trước là số đã lưu;
// không có nguồn dự báo nên cột Dự báo luôn là "—". "Theo dõi" chỉ đánh dấu trên trình duyệt này, không gửi nhắc nhở.
import { ChevronRight, Star } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Card, cx } from "@/components/ui/Card";
import { fmtDate } from "@/lib/format";
import { WATCH_KEY, useStoredList, worldPeriod, worldValue } from "@/lib/macroWorld";
import type { MacroCalendar, MacroCalendarEntry, MacroIndicator } from "@/lib/types";
import { Drawer, DrawerSection } from "./Drawer";
import { WorldSpark } from "./WorldSpark";

// Mức tác động thường gặp tới thị trường (quy ước của trang, ghi ở docs/macro.md#lịch-công-bố-thế-giới), không phải dự báo
const IMPACT: Record<string, 1 | 2 | 3> = { fomc: 3, us_cpi_yoy: 3, us_unrate: 3, us_pce: 3, us_gdp: 2, us_retail: 2, us_ppi: 2 };
const IMPACT_LABEL = { 3: "Cao", 2: "Vừa", 1: "Thấp" } as const;
type Kind = "rates" | "inflation" | "jobs" | "growth";
const KIND: Record<string, Kind> = { fomc: "rates", us_cpi_yoy: "inflation", us_pce: "inflation", us_ppi: "inflation", us_unrate: "jobs", us_gdp: "growth", us_retail: "growth" };
const KIND_LABEL: Record<Kind, string> = { rates: "Lãi suất", inflation: "Lạm phát", jobs: "Việc làm", growth: "Tăng trưởng, tiêu dùng" };
const WEEKDAY = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

type RangeKey = "all" | "today" | "tomorrow" | "week" | "next" | "custom";
const RANGES: { key: RangeKey; label: string }[] = [
  { key: "all", label: "Tất cả" }, { key: "today", label: "Hôm nay" }, { key: "tomorrow", label: "Ngày mai" },
  { key: "week", label: "Tuần này" }, { key: "next", label: "Tuần tới" }, { key: "custom", label: "Tùy chỉnh" },
];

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
const dayOf = (e: MacroCalendarEntry) => e.local_date ?? e.date;
const keyOf = (e: MacroCalendarEntry) => `${e.item}:${e.date}`;
const weekday = (day: string) => WEEKDAY[new Date(`${day}T00:00:00Z`).getUTCDay()];

function Dots({ level }: { level: 1 | 2 | 3 }) {
  return (
    <span className="inline-flex items-center gap-1.5" title={`Tác động ${IMPACT_LABEL[level].toLowerCase()}`}>
      <span aria-hidden="true" className="flex gap-0.5">
        {[1, 2, 3].map((i) => <span key={i} className={cx("size-1.5 rounded-full", i <= level ? (level === 3 ? "bg-notice-warn" : "bg-fg-2") : "bg-line-strong")} />)}
      </span>
      <span className="text-xs text-fg-2">{IMPACT_LABEL[level]}</span>
    </span>
  );
}

function actual(e: MacroCalendarEntry, card?: MacroIndicator): { text: string; note?: string } {
  if (e.status === "published" && e.value != null) return { text: worldValue(e.value, e.unit ?? card?.unit ?? "", card?.key) };
  if (e.status === "held") {
    const v = card?.latest;
    return v && v.period >= e.date ? { text: worldValue(v.value, card!.unit, card!.key), note: "Mức Fed sau họp" } : { text: "Đã họp" };
  }
  if (e.status === "released") return { text: "Đã công bố", note: "Trang chưa lưu số của báo cáo này" };
  if (e.status === "missing") return { text: "Chưa có số", note: "Đã qua ngày công bố, nguồn chưa có số" };
  return { text: "—" };
}

function previous(e: MacroCalendarEntry, card?: MacroIndicator): string {
  const p = e.prev ?? e.previous;
  if (!p) return "—";
  return worldValue(p.value, e.unit ?? card?.unit ?? "", card?.key);
}

/** Đồng hồ đếm ngược tới giờ công bố (giờ máy người xem, mốc do server tính); chỉ chạy sau khi gắn để không lệch SSR. */
function useNow(): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => { clearTimeout(first); clearInterval(id); };
  }, []);
  return now;
}
function countdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const pad = (x: number) => String(x).padStart(2, "0");
  return d > 0 ? `${d} ngày ${pad(h)}:${pad(m)}:${pad(sec)}` : `${pad(h)}:${pad(m)}:${pad(sec)}`;
}

export function WorldCalendar({ cal, byKey, onPick, today, rid }: {
  cal: MacroCalendar; byKey: Map<string, MacroIndicator>; onPick: (k: string) => void; today: string; rid: string;
}) {
  const [range, setRange] = useState<RangeKey>("all");
  const [custom, setCustom] = useState({ start: shift(today, -7), end: shift(today, 30) });
  const [impact, setImpact] = useState<Set<number>>(new Set([1, 2, 3]));
  const [kind, setKind] = useState<Kind | "all">("all");
  const [watchedOnly, setWatchedOnly] = useState(false);
  const [watch, setWatch] = useStoredList(WATCH_KEY, 100);
  const [open, setOpen] = useState<MacroCalendarEntry | null>(null);
  const now = useNow();

  const all = useMemo(() => {
    const seen = new Set<string>();
    return [...cal.recent, ...cal.upcoming]
      .filter((e) => { const k = keyOf(e); if (seen.has(k)) return false; seen.add(k); return true; })
      .sort((a, b) => (a.at_local ?? dayOf(a)).localeCompare(b.at_local ?? dayOf(b)));
  }, [cal]);

  const [lo, hi] = useMemo((): [string, string] => {
    const mon = monday(today);
    switch (range) {
      case "today": return [today, today];
      case "tomorrow": return [shift(today, 1), shift(today, 1)];
      case "week": return [mon, shift(mon, 6)];
      case "next": return [shift(mon, 7), shift(mon, 13)];
      case "custom": return [custom.start, custom.end];
      default: return [shift(today, -cal.back), shift(today, cal.ahead)];
    }
  }, [range, today, custom, cal.back, cal.ahead]);

  const rows = all.filter((e) => {
    const d = dayOf(e);
    return d >= lo && d <= hi && impact.has(IMPACT[e.item] ?? 1) && (kind === "all" || KIND[e.item] === kind)
      && (!watchedOnly || watch.includes(keyOf(e)));
  });
  const days = [...new Set(rows.map(dayOf))];

  // sự kiện kế tiếp: mốc giờ Việt Nam chưa qua theo đồng hồ người xem; trước khi gắn dùng ngày của server
  const nextEvent = all.find((e) => (now != null && e.at_local ? Date.parse(e.at_local) > now : dayOf(e) >= today && !e.status));
  const toggleWatch = (e: MacroCalendarEntry) => {
    const k = keyOf(e);
    setWatch(watch.includes(k) ? watch.filter((x) => x !== k) : [k, ...watch]);
  };
  const chip = (on: boolean) => cx(
    "inline-flex h-8 cursor-pointer items-center rounded-md px-2.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-macro",
    on ? "bg-macro/15 text-fg ring-1 ring-macro/60" : "text-fg-2 hover:bg-raised hover:text-fg",
  );
  // ngày cuối của lịch phát hành FRED đã lấy về (họp FOMC chép từ lịch Fed, không tính)
  const fredDays = all.filter((e) => e.item !== "fomc" && !e.estimated).map((e) => e.date);
  const lastFrom = fredDays.length ? fredDays[fredDays.length - 1] : null;

  const star = (e: MacroCalendarEntry) => {
    const on = watch.includes(keyOf(e));
    return (
      <button type="button" aria-pressed={on} aria-label={on ? `Bỏ theo dõi ${e.name}` : `Theo dõi ${e.name}`}
        onClick={(ev) => { ev.stopPropagation(); toggleWatch(e); }}
        className={cx("grid size-8 cursor-pointer place-items-center rounded-md transition-colors duration-150 hover:bg-raised focus-visible:outline-2 focus-visible:outline-macro", on ? "text-notice-warn" : "text-faint hover:text-fg")}>
        <Star className="size-4" fill={on ? "currentColor" : "none"} aria-hidden="true" />
      </button>
    );
  };

  const timeCell = (e: MacroCalendarEntry) => e.local_time ? (
    <span title={`${e.origin_time} giờ ${e.origin_tz === "America/New_York" ? "New York" : e.origin_tz} ngày ${fmtDate(e.date)}`}
      className="font-mono text-sm text-fg tabular-nums underline decoration-line-strong decoration-dotted underline-offset-4">{e.local_time}</span>
  ) : <span className="text-xs text-muted" title="Cơ quan công bố chỉ cho biết ngày">Chưa rõ giờ</span>;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {nextEvent && (
        <Card className="flex-row flex-wrap items-center justify-between gap-x-6 gap-y-2 border-macro/40">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-[11px] font-semibold tracking-wide text-macro uppercase">Sự kiện kế tiếp</span>
            <span className="text-base font-semibold text-fg">{nextEvent.name}</span>
            <span className="text-xs text-muted tabular-nums">
              {weekday(dayOf(nextEvent))}, {fmtDate(dayOf(nextEvent))}{nextEvent.local_time ? ` lúc ${nextEvent.local_time} giờ Việt Nam` : ""}
              {nextEvent.estimated ? " · ngày tạm định" : ""}
            </span>
          </div>
          <div className="flex flex-col items-end gap-0.5">
            <span className="text-[11px] text-muted">Còn</span>
            <span className="min-w-[9ch] text-right font-mono text-xl font-semibold text-fg tabular-nums" aria-live="off">
              {now != null && nextEvent.at_local ? countdown(Date.parse(nextEvent.at_local) - now) : nextEvent.days != null ? `${nextEvent.days} ngày` : "—"}
            </span>
          </div>
        </Card>
      )}

      <Card className="gap-4">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
          <div className="flex flex-col gap-0.5">
            <h2 className="m-0 text-lg font-semibold text-fg">Lịch kinh tế</h2>
            <p className="m-0 text-xs text-muted tabular-nums">
              Giờ Việt Nam (GMT+7) · {fmtDate(shift(today, -cal.back))} – {fmtDate(shift(today, cal.ahead))}
            </p>
          </div>
          <div role="group" aria-label="Khoảng ngày" className="flex flex-wrap items-center gap-0.5">
            {RANGES.map((r) => <button key={r.key} type="button" aria-pressed={range === r.key} className={chip(range === r.key)} onClick={() => setRange(r.key)}>{r.label}</button>)}
          </div>
        </div>
        {range === "custom" && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <label htmlFor={`${rid}-cal-from`}>Từ</label>
            <input id={`${rid}-cal-from`} type="date" value={custom.start} max={custom.end}
              onChange={(e) => e.target.value && setCustom({ ...custom, start: e.target.value })}
              className="h-8 rounded-md border border-line bg-sunken px-2 font-mono text-xs text-fg tabular-nums" />
            <label htmlFor={`${rid}-cal-to`}>đến</label>
            <input id={`${rid}-cal-to`} type="date" value={custom.end} min={custom.start}
              onChange={(e) => e.target.value && setCustom({ ...custom, end: e.target.value })}
              className="h-8 rounded-md border border-line bg-sunken px-2 font-mono text-xs text-fg tabular-nums" />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-line py-2.5 text-xs text-fg-2">
          <label className="flex items-center gap-1.5">
            <span className="text-muted">Quốc gia</span>
            <select disabled value="us" className="h-8 rounded-md border border-line bg-sunken px-2 text-xs text-fg" aria-describedby={`${rid}-cal-country`}>
              <option value="us">Mỹ</option>
            </select>
            <span id={`${rid}-cal-country`} className="sr-only">Hiện chỉ có lịch của Mỹ</span>
          </label>
          <span role="group" aria-label="Tác động" className="flex items-center gap-2">
            <span className="text-muted">Tác động</span>
            {([3, 2] as const).map((l) => (
              <label key={l} className="flex items-center gap-1">
                <input type="checkbox" className="accent-macro" checked={impact.has(l)}
                  onChange={() => setImpact((s) => { const n = new Set(s); if (n.has(l)) n.delete(l); else n.add(l); return n; })} />
                {IMPACT_LABEL[l]}
              </label>
            ))}
          </span>
          <label className="flex items-center gap-1.5">
            <span className="text-muted">Loại</span>
            <select value={kind} onChange={(e) => setKind(e.target.value as Kind | "all")}
              className="h-8 rounded-md border border-line bg-sunken px-2 text-xs text-fg focus:border-macro focus:outline-none">
              <option value="all">Tất cả</option>
              {(Object.keys(KIND_LABEL) as Kind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-1.5">
            <input type="checkbox" className="accent-macro" checked={watchedOnly} onChange={(e) => setWatchedOnly(e.target.checked)} />
            Đã theo dõi <span className="font-mono text-faint tabular-nums">({watch.filter((k) => all.some((e) => keyOf(e) === k)).length})</span>
          </label>
        </div>

        {rows.length === 0 ? (
          <div className="flex min-h-40 flex-col items-center justify-center gap-2 text-center">
            <p className="m-0 text-sm text-fg-2">Không có sự kiện trong khoảng và bộ lọc đang chọn.</p>
            <button type="button" onClick={() => { setRange("all"); setImpact(new Set([1, 2, 3])); setKind("all"); setWatchedOnly(false); }}
              className="cursor-pointer text-xs text-macro underline-offset-2 hover:underline">Xem tất cả sự kiện</button>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {days.map((day) => {
              const items = rows.filter((e) => dayOf(e) === day);
              const when = day < today ? "past" : day === today ? "today" : "future";
              return (
                <section key={day} aria-label={`${weekday(day)}, ${fmtDate(day)}`} className="flex flex-col gap-1">
                  <h3 className={cx("m-0 flex items-baseline gap-2 text-sm font-semibold tabular-nums", when === "past" ? "text-muted" : "text-fg")}>
                    {weekday(day)}, {fmtDate(day)}
                    {when === "today" && <span className="rounded bg-macro/15 px-1.5 py-0.5 text-[10px] font-semibold text-macro uppercase">Hôm nay</span>}
                  </h3>
                  {/* màn rộng: bảng; màn hẹp: danh sách */}
                  <div className="hidden md:block">
                    <table className="w-full table-fixed border-collapse text-sm tabular-nums">
                      <colgroup>
                        <col className="w-[84px]" /><col className="w-[72px]" /><col /><col className="w-[96px]" />
                        <col className="w-[120px]" /><col className="w-[80px]" /><col className="w-[110px]" /><col className="w-[64px]" />
                      </colgroup>
                      {day === days[0] && (
                        <thead>
                          <tr className="text-left text-[11px] font-medium text-muted">
                            <th scope="col" className="py-1.5 font-medium">Giờ VN</th>
                            <th scope="col" className="py-1.5 font-medium">Quốc gia</th>
                            <th scope="col" className="py-1.5 font-medium">Sự kiện</th>
                            <th scope="col" className="py-1.5 font-medium">Tác động</th>
                            <th scope="col" className="py-1.5 text-right font-medium">Thực tế</th>
                            <th scope="col" className="py-1.5 text-right font-medium">Dự báo</th>
                            <th scope="col" className="py-1.5 text-right font-medium">Kỳ trước</th>
                            <th scope="col" className="py-1.5 text-center font-medium" title="Đánh dấu trên trình duyệt này, không gửi nhắc nhở">Theo dõi</th>
                          </tr>
                        </thead>
                      )}
                      <tbody>
                        {items.map((e) => {
                          const card = e.card ? byKey.get(e.card) : undefined;
                          const a = actual(e, card);
                          const isNext = nextEvent && keyOf(nextEvent) === keyOf(e);
                          return (
                            <tr key={keyOf(e)} onClick={() => setOpen(e)}
                              className={cx("cursor-pointer border-t border-line transition-colors duration-150 hover:bg-raised",
                                isNext && "bg-macro/10", when === "past" && "text-fg-2")}>
                              <td className="py-2 pr-2">{timeCell(e)}</td>
                              <td className="py-2 pr-2 text-xs text-fg-2">{e.country ?? "Mỹ"}</td>
                              <td className="py-2 pr-2">
                                <button type="button" onClick={(ev) => { ev.stopPropagation(); setOpen(e); }}
                                  className="flex w-full cursor-pointer flex-col items-start text-left focus-visible:outline-2 focus-visible:outline-macro">
                                  <span className={cx("truncate font-medium", when === "past" ? "text-fg-2" : "text-fg")}>{e.name}</span>
                                  <span className="text-[11px] text-muted">
                                    {e.period && e.freq !== "E" ? `Kỳ ${worldPeriod(e.period, e.freq)}` : e.note ? e.note.split(".")[0] : ""}
                                    {e.estimated ? " · ngày tạm định" : ""}{isNext ? " · kế tiếp" : ""}
                                  </span>
                                </button>
                              </td>
                              <td className="py-2 pr-2"><Dots level={IMPACT[e.item] ?? 1} /></td>
                              <td className="py-2 pr-2 text-right font-mono" title={a.note}>
                                <span className={a.text === "—" || a.note ? "text-muted" : "text-fg"}>{a.text}</span>
                              </td>
                              <td className="py-2 pr-2 text-right font-mono text-muted" title="Chưa có nguồn dự báo đáng tin cậy">—</td>
                              <td className="py-2 pr-2 text-right font-mono text-fg-2">{previous(e, card)}</td>
                              <td className="py-2 text-center">{star(e)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <ul className="m-0 flex list-none flex-col p-0 md:hidden">
                    {items.map((e) => {
                      const card = e.card ? byKey.get(e.card) : undefined;
                      const a = actual(e, card);
                      const isNext = nextEvent && keyOf(nextEvent) === keyOf(e);
                      return (
                        <li key={keyOf(e)} className={cx("flex items-center gap-2 border-t border-line py-2", isNext && "bg-macro/10")}>
                          <button type="button" onClick={() => setOpen(e)} className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 text-left">
                            <span className="w-12 shrink-0 pt-0.5">{timeCell(e)}</span>
                            <span className="flex min-w-0 flex-1 flex-col gap-1">
                              <span className="text-sm font-medium text-fg">{e.name}</span>
                              <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted tabular-nums">
                                <Dots level={IMPACT[e.item] ?? 1} />
                                <span>Thực tế <span className="font-mono text-fg-2">{a.text}</span></span>
                                <span>Kỳ trước <span className="font-mono text-fg-2">{previous(e, card)}</span></span>
                              </span>
                            </span>
                          </button>
                          {star(e)}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
        <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-[11px] text-faint">
          <li>Giờ công bố theo lịch cơ quan Mỹ (CPI, việc làm, PCE, GDP 08:30; Fed 14:00 giờ New York), đổi sang giờ Việt Nam theo giờ mùa hè, mùa đông của Mỹ. Di chuột lên giờ để xem giờ gốc.</li>
          <li>Lịch phát hành FRED hiện có tới {lastFrom ? fmtDate(lastFrom) : "—"}; lịch năm sau hiện khi cơ quan công bố đăng. Chưa có nguồn dự báo nên cột Dự báo để “—”.</li>
          <li>Mức tác động là quy ước của trang theo mức thị trường thường phản ứng, không phải dự báo. Theo dõi chỉ lưu trên trình duyệt này, không gửi nhắc nhở.</li>
        </ul>
      </Card>

      <Drawer open={!!open} onClose={() => setOpen(null)} title={open?.name ?? ""}
        subtitle={open && <>{weekday(dayOf(open))}, {fmtDate(dayOf(open))}{open.local_time ? ` · ${open.local_time} giờ Việt Nam (${open.origin_time} giờ New York)` : ""}</>}>
        {open && (() => {
          const card = open.card ? byKey.get(open.card) : undefined;
          const a = actual(open, card);
          return (
            <>
              <DrawerSection n={1} title="Số liệu">
                <dl className="m-0 grid grid-cols-3 gap-2 tabular-nums">
                  {[["Thực tế", a.text], ["Dự báo", "—"], ["Kỳ trước", previous(open, card)]].map(([l, v]) => (
                    <div key={l} className="flex flex-col gap-0.5 rounded-lg bg-sunken px-3 py-2">
                      <dt className="text-[11px] text-muted">{l}</dt>
                      <dd className="m-0 font-mono text-sm text-fg">{v}</dd>
                    </div>
                  ))}
                </dl>
                {a.note && <p className="m-0 mt-2 text-xs text-muted">{a.note}.</p>}
                {open.period && open.freq !== "E" && <p className="m-0 mt-2 text-xs text-muted">Kỳ số liệu: {worldPeriod(open.period, open.freq)}.</p>}
              </DrawerSection>
              <DrawerSection n={2} title="Ý nghĩa">{open.meaning ?? open.note}</DrawerSection>
              {open.markets && <DrawerSection n={3} title="Thị trường thường phản ứng">{open.markets}</DrawerSection>}
              {card?.world?.spark && card.world.spark.length > 1 && (
                <DrawerSection n={4} title={`Lịch sử: ${card.name}`}>
                  <WorldSpark points={card.world.spark} label={card.name} freq={card.freq} unit={card.unit} ckey={card.key} className="h-24 w-full" />
                  <p className="m-0 mt-1 text-[11px] text-faint">{card.world.spark_basis}</p>
                </DrawerSection>
              )}
              <DrawerSection n={5} title="Nguồn">
                {open.agency ?? open.source}{open.estimated ? ". Ngày tạm định theo lịch năm trước, sẽ cập nhật khi cơ quan công bố đăng lịch chính thức." : "."}
              </DrawerSection>
              {card?.latest && (
                <button type="button" onClick={() => { setOpen(null); onPick(card.key); }}
                  className="inline-flex h-9 cursor-pointer items-center justify-center gap-1 rounded-md border border-line-strong text-sm font-medium text-fg-2 hover:border-macro/60 hover:text-fg focus-visible:outline-2 focus-visible:outline-macro">
                  Xem biểu đồ {card.name}<ChevronRight className="size-4" aria-hidden="true" />
                </button>
              )}
            </>
          );
        })()}
      </Drawer>
    </div>
  );
}
