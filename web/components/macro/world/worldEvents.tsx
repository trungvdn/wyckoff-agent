"use client";

// Sự kiện lịch kinh tế Thế giới V1.1 dùng chung cho Tổng quan (Sự kiện sắp tới) và tab Lịch kinh tế: một mốc thời gian
// duy nhất cho mỗi sự kiện (`at_local`, server đổi từ giờ gốc New York sang Asia/Ho_Chi_Minh bằng zoneinfo), số ngày
// còn lại theo ngày Việt Nam (`days`), đồng hồ đếm ngược đọc cùng mốc. Số của lần công bố là `metrics` (mỗi chỉ số một
// số, đơn vị, kỳ trước riêng; wyckoff/macro_world.py `release_metrics`): không lấy số kỳ sau, không dùng EFFR thay cho
// biên lãi suất mục tiêu của FOMC.
import { ChevronRight, Star } from "lucide-react";
import { useEffect, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDate } from "@/lib/format";
import { worldChange, worldPeriod, worldValue, type ChartFocus, type WorldPick } from "@/lib/macroWorld";
import type { MacroCalendarEntry, MacroIndicator, MacroReleaseMetric } from "@/lib/types";
import { Drawer, DrawerSection } from "./Drawer";
import { WorldSpark } from "./WorldSpark";

// Mức tác động thường gặp tới thị trường (quy ước của trang, docs/macro.md#lịch-công-bố-thế-giới), không phải dự báo
export const IMPACT: Record<string, 1 | 2 | 3> = { fomc: 3, us_cpi_yoy: 3, us_unrate: 3, us_pce: 3, us_gdp: 2, us_retail: 2, us_ppi: 2 };
export const IMPACT_LABEL = { 3: "Cao", 2: "Vừa", 1: "Thấp" } as const;
export type Kind = "rates" | "inflation" | "jobs" | "growth";
export const KIND: Record<string, Kind> = { fomc: "rates", us_cpi_yoy: "inflation", us_pce: "inflation", us_ppi: "inflation", us_unrate: "jobs", us_gdp: "growth", us_retail: "growth" };
export const KIND_LABEL: Record<Kind, string> = { rates: "Lãi suất", inflation: "Lạm phát", jobs: "Việc làm", growth: "Tăng trưởng, tiêu dùng" };
const WEEKDAY = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

export const dayOf = (e: MacroCalendarEntry) => e.local_date ?? e.date;
export const keyOf = (e: MacroCalendarEntry) => `${e.item}:${e.date}`;
export const weekday = (day: string) => WEEKDAY[new Date(`${day}T00:00:00Z`).getUTCDay()];

/** "Thứ Tư, 28/01/2027 · 02:00" theo giờ Việt Nam. */
export function whenText(e: MacroCalendarEntry): string {
  return `${weekday(dayOf(e))}, ${fmtDate(dayOf(e))}${e.local_time ? ` · ${e.local_time}` : ""}`;
}
/** Giờ gốc: "14:00 ngày 27/01/2027 giờ New York". */
export function originText(e: MacroCalendarEntry): string | null {
  if (!e.origin_time) return null;
  // origin_tz là nhãn server đã viết sẵn ("giờ New York", macro_calendar.TZ_LABEL)
  return `${e.origin_time} ngày ${fmtDate(e.date)}${e.origin_tz ? ` ${e.origin_tz}` : ""}`;
}

/** Đồng hồ người xem, chỉ chạy sau khi gắn (không lệch SSR); dừng khi gỡ. */
export function useNow(every = 1000): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, every);
    return () => { clearTimeout(first); clearInterval(id); };
  }, [every]);
  return now;
}
export function countdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const pad = (x: number) => String(x).padStart(2, "0");
  return d > 0 ? `${d} ngày ${pad(h)}:${pad(m)}:${pad(sec)}` : `${pad(h)}:${pad(m)}:${pad(sec)}`;
}
/** "Hôm nay", "Ngày mai", "còn 5 ngày" theo `days` (ngày Việt Nam) của server. */
export function daysLeft(e: MacroCalendarEntry): string | null {
  if (e.days == null) return null;
  return e.days === 0 ? "Hôm nay" : e.days === 1 ? "Ngày mai" : `còn ${e.days} ngày`;
}

export function Dots({ level, compact }: { level: 1 | 2 | 3; compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5" title={`Tác động ${IMPACT_LABEL[level].toLowerCase()}`}>
      <span aria-hidden="true" className="flex gap-0.5">
        {[1, 2, 3].map((i) => <span key={i} className={cx("size-1.5 rounded-full", i <= level ? (level === 3 ? "bg-notice-warn" : "bg-fg-2") : "bg-line-strong")} />)}
      </span>
      <span className={cx("text-xs text-fg-2", compact && "sr-only")}>{IMPACT_LABEL[level]}</span>
    </span>
  );
}

/** Số chính của một dòng lịch: chỉ số đầu của `metrics`; sự kiện không có số (FOMC) thì trạng thái. */
export function headlineMetric(e: MacroCalendarEntry): MacroReleaseMetric | null {
  return e.metrics?.find((m) => m.value != null) ?? e.metrics?.[0] ?? null;
}
export function metricValue(m: MacroReleaseMetric | null | undefined, v?: number | null): string {
  if (!m) return "—";
  const x = v === undefined ? m.value : v;
  return x == null ? "—" : worldValue(x, m.unit, m.key);
}

/** Ô Thực tế: số của đúng kỳ; FOMC chỉ ghi đã họp (chưa có nguồn biên mục tiêu); chưa có số thì nói rõ. */
export function actualText(e: MacroCalendarEntry): { text: string; muted: boolean; note?: string } {
  const m = headlineMetric(e);
  if (e.item === "fomc") {
    return e.status === "held"
      ? { text: "Đã họp", muted: true, note: "Trang chưa có nguồn cho biên lãi suất mục tiêu sau họp; lãi suất hiệu dụng (EFFR) không thay cho quyết định." }
      : { text: "—", muted: true };
  }
  if (!e.status) return { text: "—", muted: true };
  if (m && m.value != null) return { text: metricValue(m), muted: false, note: m.revised ? "Số đã được sửa sau lần công bố đầu" : undefined };
  if (e.status === "released") return { text: "Đã công bố", muted: true, note: "Trang chưa lưu số của báo cáo này" };
  return { text: "Chưa có số", muted: true, note: "Đã qua ngày công bố, nguồn chưa có số của kỳ này" };
}
/** Cột Thực tế của bảng lịch: chỉ số định lượng do API gửi, thiếu thì "—" (không đổi thành 0). Trạng thái sự kiện
 *  (Đã họp, Đã công bố, Chưa có số) tách sang `eventStatus` để cột số chỉ có số. */
export function actualValue(e: MacroCalendarEntry): { text: string; note?: string } {
  const m = e.item === "fomc" || !e.status ? null : headlineMetric(e);
  if (m && m.value != null) return { text: metricValue(m), note: m.revised ? "Số đã được sửa sau lần công bố đầu" : undefined };
  return { text: "—" };
}
/** Trạng thái của sự kiện theo `status` của API, hiện ở dòng phụ dưới tên sự kiện; chưa tới ngày thì không có nhãn. */
export function eventStatus(e: MacroCalendarEntry): { label: string; note?: string } | null {
  if (e.item === "fomc") {
    return e.status === "held"
      ? { label: "Đã họp", note: "Trang chưa có nguồn cho biên lãi suất mục tiêu sau họp; lãi suất hiệu dụng (EFFR) không thay cho quyết định." }
      : null;
  }
  if (!e.status) return null;
  const m = headlineMetric(e);
  if (m && m.value != null) return { label: "Đã công bố" };
  if (e.status === "released") return { label: "Đã công bố", note: "Trang chưa lưu số của báo cáo này" };
  return { label: "Chưa có số", note: "Đã qua ngày công bố, nguồn chưa có số của kỳ này" };
}
export function previousText(e: MacroCalendarEntry): string {
  const m = headlineMetric(e);
  if (m?.prev) return metricValue(m, m.prev.value);
  if (e.item === "fomc" || !e.metrics) return "—";
  return "—";
}

export function WatchStar({ on, name, onToggle }: { on: boolean; name: string; onToggle: () => void }) {
  return (
    <button type="button" aria-pressed={on} aria-label={on ? `Bỏ theo dõi ${name}` : `Theo dõi ${name}`}
      title="Đánh dấu trên trình duyệt này, không gửi nhắc nhở"
      onClick={(ev) => { ev.stopPropagation(); onToggle(); }}
      className={cx("grid size-8 cursor-pointer place-items-center rounded-md transition-colors duration-150 hover:bg-raised focus-visible:outline-2 focus-visible:outline-macro", on ? "text-notice-warn" : "text-faint hover:text-fg")}>
      <Star className="size-4" fill={on ? "currentColor" : "none"} aria-hidden="true" />
    </button>
  );
}

function MetricRow({ m }: { m: MacroReleaseMetric }) {
  const kind = m.change_kind;
  return (
    <div className="flex flex-col gap-1.5 rounded-lg bg-sunken px-3 py-2.5">
      <span className="flex items-center justify-between gap-2 text-xs font-medium text-fg-2">
        {m.label}
        {m.revised && <span className="rounded bg-notice-warn/10 px-1.5 py-0.5 text-xs font-medium text-notice-warn">Đã sửa</span>}
      </span>
      <dl className="m-0 grid grid-cols-3 gap-2 tabular-nums">
        <div className="flex flex-col"><dt className="text-xs text-muted">Thực tế</dt><dd className="m-0 font-mono text-sm font-semibold text-fg">{metricValue(m)}</dd></div>
        <div className="flex flex-col"><dt className="text-xs text-muted">Kỳ trước</dt><dd className="m-0 font-mono text-sm text-fg-2">{metricValue(m, m.prev?.value ?? null)}</dd></div>
        <div className="flex flex-col"><dt className="text-xs text-muted">Thay đổi</dt><dd className="m-0 font-mono text-sm text-fg-2">{m.change == null ? "—" : worldChange(m.change, kind, m.unit, false)}</dd></div>
      </dl>
      <span className="text-xs text-muted tabular-nums">
        {m.period ? `Kỳ ${worldPeriod(m.period, m.freq)}` : ""}{m.prev ? ` · kỳ trước ${worldPeriod(m.prev.period, m.freq)}` : ""}
        {m.value == null && m.period ? " · chưa có số của kỳ này" : ""}
      </span>
    </div>
  );
}

/** Ngăn chi tiết một sự kiện: số theo từng chỉ số, lịch sử, ý nghĩa, nguồn. */
/** Mốc của sự kiện trên biểu đồ chỉ số: lần công bố có kỳ số liệu thì đánh dấu kỳ đó (điểm có số), họp FOMC đánh dấu
 *  ngày ra quyết định. */
export function eventFocus(e: MacroCalendarEntry): ChartFocus {
  return { date: e.period && e.freq !== "E" ? e.period : e.date, label: `${e.name} · ${fmtDate(dayOf(e))}` };
}

export function EventDrawer({ e, byKey, onClose, onPick }: {
  e: MacroCalendarEntry | null; byKey: Map<string, MacroIndicator>; onClose: () => void; onPick: WorldPick;
}) {
  const card = e?.card ? byKey.get(e.card) : undefined;
  const origin = e ? originText(e) : null;
  const fomc = e?.item === "fomc";
  const a = e ? actualText(e) : null;
  return (
    <Drawer open={!!e} onClose={onClose} title={e?.name ?? ""}
      subtitle={e && (
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
          <Dots level={IMPACT[e.item] ?? 1} />
          <span>{whenText(e)}{e.local_time ? " giờ Việt Nam" : ""}</span>
          {e.estimated && <span className="text-notice-warn">ngày tạm định</span>}
        </span>
      )}
      footer={card?.latest && (
        <button type="button" onClick={() => { onClose(); onPick(card.key, undefined, eventFocus(e!)); }}
          className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-md border border-line-strong px-3 text-sm font-medium text-fg-2 transition-colors duration-150 hover:border-macro/60 hover:text-fg focus-visible:outline-2 focus-visible:outline-macro">
          Xem biểu đồ {card.name}<ChevronRight className="size-4" aria-hidden="true" />
        </button>
      )}>
      {e && (
        <>
          <DrawerSection title="Thời điểm">
            <p className="m-0 tabular-nums">
              {e.local_time ? <>{e.local_time} ngày {fmtDate(dayOf(e))} giờ Việt Nam</> : <>Ngày {fmtDate(dayOf(e))}, cơ quan công bố chỉ cho biết ngày</>}
              {origin && <span className="block text-xs text-muted">Giờ gốc: {origin}</span>}
              {fomc && <span className="block text-xs text-muted">Ngày họp kết thúc theo giờ New York; quyết định công bố lúc 14:00 giờ New York.</span>}
            </p>
          </DrawerSection>
          {fomc ? (
            <DrawerSection title="Kết quả">
              <p className="m-0">{e.status === "held" ? "Cuộc họp đã diễn ra." : "Chưa diễn ra."} {a?.note ?? ""}</p>
            </DrawerSection>
          ) : e.metrics && e.metrics.length > 0 ? (
            <DrawerSection title={e.status ? "Số liệu công bố" : "Số liệu kỳ trước"}>
              <div className="flex flex-col gap-2">{e.metrics.map((m) => <MetricRow key={m.key} m={m} />)}</div>
              <p className="m-0 mt-2 text-xs text-muted">
                Chưa có nguồn dự báo đáng tin cậy nên không hiện Dự báo. Ngày lưu số là ngày đồng bộ, không phải giờ công bố gốc.
              </p>
            </DrawerSection>
          ) : (
            <DrawerSection title="Số liệu">
              <p className="m-0">{a?.text === "Đã công bố" ? "Báo cáo đã công bố, trang chưa lưu số của báo cáo này." : "Chưa có số liệu cho sự kiện này."}</p>
            </DrawerSection>
          )}
          {card?.world?.spark && card.world.spark.length > 1 && (
            <DrawerSection title={`Lịch sử: ${card.name}`}>
              <WorldSpark points={card.world.spark} label={card.name} freq={card.freq} unit={card.unit} ckey={card.key} className="h-28 w-full" />
              <p className="m-0 mt-1 text-xs text-muted">{card.world.spark_basis}</p>
            </DrawerSection>
          )}
          <DrawerSection title="Ý nghĩa">{e.meaning ?? e.note}</DrawerSection>
          {e.markets && <DrawerSection title="Thị trường thường phản ứng">{e.markets}</DrawerSection>}
          <DrawerSection title="Nguồn">
            {e.agency ?? e.source}{e.period && e.freq !== "E" ? ` · kỳ ${worldPeriod(e.period, e.freq)}` : ""}
            {e.estimated ? ". Ngày tạm định theo lịch năm trước, sẽ cập nhật khi cơ quan công bố đăng lịch chính thức." : "."}
          </DrawerSection>
        </>
      )}
    </Drawer>
  );
}
