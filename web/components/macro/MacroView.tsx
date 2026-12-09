"use client";

// Trang Vĩ mô Việt Nam / Thế giới (#83, docs/macro.md#giao-diện), kiểu trạm số liệu vĩ mô: hàng tab ghim đầu khung
// (Tổng quan, Chỉ số, Lịch công bố) kèm kỳ dữ liệu mới nhất.
// - Tổng quan (MacroOverview.tsx): 4 thẻ tín hiệu của Tóm tắt kỳ này, lưới thẻ chỉ số có đường 12 kỳ, cột Sắp công bố.
// - Chỉ số: danh sách chỉ số theo nhóm bên trái (28%), biểu đồ của chỉ số đang chọn bên phải (màn hẹp: mở ngay dưới
//   dòng được bấm), thanh công cụ một hàng gồm khoảng thời gian (12 tháng, 3, 5, 10 năm, tất cả, hoặc tháng bắt đầu /
//   kết thúc) và cách xem theo tháng / năm. "Tùy chỉnh": thêm, bỏ, đổi chỗ chỉ số, lưu theo tài khoản.
// - Lịch công bố (MacroCalendarView.tsx).
// Mọi con số do API tính; trang chỉ mô tả diễn biến, không gắn tốt xấu cho chiều tăng giảm.
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { TabStatus } from "@/components/layout/TabStatus";
import { Button } from "@/components/ui/Button";
import { Card, cx } from "@/components/ui/Card";
import { PlusIcon } from "@/components/ui/Icons";
import { Skeleton } from "@/components/ui/Skeleton";
import { UnderlineTabs } from "@/components/ui/UnderlineTabs";
import { ApiError, getMacroSeries, saveMacroLayout } from "@/lib/api";
import { smoothScrollTo } from "@/lib/scroll";
import { fmtDate } from "@/lib/format";
import {
  GROUP_LABEL, GROUP_ORDER, macroChange, macroGroup, macroLatestPeriod, macroNote, macroPeriod, macroPeriodLong, macroValue,
} from "@/lib/macro";
import type { MacroIndicator, MacroOverview, MacroSeries } from "@/lib/types";
import { MacroChart } from "./MacroChart";
import { ChangeBadge, NewBadge } from "./MacroBits";
import { CalendarBlock } from "./MacroCalendarView";
import { MetricGrid, SummaryBlock, UpcomingWidget } from "./MacroOverview";
import { Segmented } from "./Segmented";

type Mode = "month" | "year";
type PresetId = "1y" | "3y" | "5y" | "10y" | "all";

/** Tab con của trang (`?muc=`): Tổng quan mặc định. */
const MACRO_TABS = [
  { key: "tong-quan", label: "Tổng quan" },
  { key: "chi-so", label: "Chỉ số" },
  { key: "lich", label: "Lịch công bố" },
] as const;
type MacroTab = (typeof MACRO_TABS)[number]["key"];

/** Nhãn ngắn trên thanh công cụ, đọc đủ bằng `name` cho trình đọc màn hình. */
const PRESETS: { id: PresetId; label: string; name: string; months?: number }[] = [
  { id: "1y", label: "12T", name: "12 tháng", months: 12 },
  { id: "3y", label: "3N", name: "3 năm", months: 36 },
  { id: "5y", label: "5N", name: "5 năm", months: 60 },
  { id: "10y", label: "10N", name: "10 năm", months: 120 },
  { id: "all", label: "Tất cả", name: "Tất cả" },
];

const YEAR_AGG = { avg: "bình quân các kỳ trong năm", end: "số cuối năm", sum: "tổng các kỳ trong năm" } as const;

/** Tháng YYYY-MM lùi `months - 1` tháng từ tháng cuối (khoảng gồm cả tháng cuối). */
function monthsBack(last: string, months: number): string {
  const d = new Date(Date.UTC(Number(last.slice(0, 4)), Number(last.slice(5, 7)) - 1, 1));
  d.setUTCMonth(d.getUTCMonth() - (months - 1));
  return d.toISOString().slice(0, 7);
}

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"));

/** Chọn tháng bằng hai ô chọn tiếng Việt (Tháng 12 | 2021), thay `<input type="month">` vốn hiện theo ngôn ngữ trình duyệt
 *  ("December 2021"). Giá trị YYYY-MM, kẹp trong [min, max] của chuỗi. */
function MonthSelect({ label, value, min, max, onChange, className }: {
  label: string; value: string; min?: string; max?: string; onChange: (v: string) => void; className: string;
}) {
  const [year, month] = value ? [value.slice(0, 4), value.slice(5, 7)] : ["", ""];
  const y0 = Number((min ?? value).slice(0, 4)) || new Date().getFullYear();
  const y1 = Number((max ?? value).slice(0, 4)) || y0;
  const years = Array.from({ length: Math.max(y1 - y0 + 1, 1) }, (_, i) => String(y0 + i));
  const emit = (y: string, m: string) => {
    let v = `${y}-${m}`;
    if (min && v < min) v = min;
    if (max && v > max) v = max;
    onChange(v);
  };
  return (
    <span role="group" aria-label={label} className="flex items-center gap-1">
      <select aria-label={`${label}: tháng`} className={className} value={month} onChange={(e) => emit(year || String(y1), e.target.value)}>
        {month === "" && <option value="" disabled>—</option>}
        {MONTH_OPTIONS.map((m) => <option key={m} value={m}>Tháng {Number(m)}</option>)}
      </select>
      <select aria-label={`${label}: năm`} className={className} value={year} onChange={(e) => emit(e.target.value, month || "01")}>
        {year === "" && <option value="" disabled>—</option>}
        {years.map((y) => <option key={y} value={y}>{y}</option>)}
      </select>
    </span>
  );
}

/** Dòng chỉ số ở cột trái tab Chỉ số: tên và kỳ, giá trị mới nhất và thay đổi so với kỳ trước; dòng đang chọn có vạch
 *  sáng bên trái. Màn hẹp: biểu đồ mở ngay dưới dòng đang chọn. */
function IndicatorRow({ c, selected, onSelect, controls }: {
  c: MacroIndicator; selected: boolean; onSelect: (el: HTMLElement) => void;
  /** id khung biểu đồ mà dòng điều khiển */
  controls?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-controls={controls}
      disabled={!c.latest}
      onClick={(e) => onSelect(e.currentTarget)}
      className={cx(
        "relative grid w-full scroll-mt-16 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 rounded-md py-2 pr-2.5 pl-3.5 text-left transition-colors menu-top:scroll-mt-40",
        "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-macro",
        // vạch bên trái: dòng đang chọn sáng màu macro kèm quầng nhẹ
        "before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full before:transition-colors",
        !c.latest
          ? "cursor-not-allowed opacity-50 before:bg-transparent"
          : selected
            ? "cursor-pointer bg-raised before:bg-macro before:shadow-[0_0_10px_1px_var(--color-macro)]"
            : "cursor-pointer before:bg-transparent hover:bg-raised/50 hover:before:bg-line-strong",
      )}
    >
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className={cx("truncate text-[13px] leading-snug font-semibold", selected ? "text-fg" : "text-fg-2")}>{c.name}</span>
        <span className="text-[11px] text-muted tabular-nums">
          {c.latest ? (c.step ? `Áp dụng từ ${fmtDate(c.latest.period)}` : macroPeriodLong(c.latest.period, c.freq)) : "Chưa có số liệu"}
        </span>
      </span>
      {c.latest ? (
        <span className="flex flex-col items-end gap-0.5 text-right">
          <span className="font-mono text-sm leading-tight font-semibold whitespace-nowrap text-fg tabular-nums">{macroValue(c.latest.value, c.unit)}</span>
          <ChangeBadge c={c.change} kind={c.change_kind} unit={c.unit} className="h-4 px-1 text-[10px]" />
        </span>
      ) : <span />}
    </button>
  );
}

const WIDE = "(min-width: 1081px)";   // breakpoint `wide` của globals.css

function subscribeWide(fn: () => void) {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener("change", fn);
  return () => mq.removeEventListener("change", fn);
}

/** Màn rộng: danh sách bên trái, biểu đồ dính bên phải. Server coi là màn rộng. */
const useWide = () => useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE).matches, () => true);

const tool =
  "grid h-11 min-w-11 cursor-pointer place-items-center rounded-md border border-line-strong px-2 text-sm text-fg-2 " +
  "transition-colors hover:enabled:border-muted hover:enabled:text-fg disabled:cursor-not-allowed disabled:opacity-40 sm:h-8 sm:min-w-8";

/** Dòng khi tùy chỉnh, sửa ngay trong danh sách: số thứ tự, tên và giá trị, nút đưa lên, đưa xuống, bỏ (giữ ít nhất
 *  một chỉ số). Không chọn biểu đồ trong lúc sửa; biểu đồ đang xem vẫn ở bên phải. */
function EditRow({ c, index, count, busy, onMove, onRemove }: {
  c: MacroIndicator; index: number; count: number; busy: boolean; onMove: (by: -1 | 1) => void; onRemove: () => void;
}) {
  return (
    <div role="group" aria-label={`Sửa thẻ ${c.name}`}
      className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 rounded-lg border border-dashed border-line-strong bg-surface py-2.5 pr-2.5 pl-3">
      <span className="w-5 text-center font-mono text-xs text-muted tabular-nums">{index + 1}</span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm leading-snug font-semibold text-fg">{c.name}</span>
        <span className="font-mono text-[11px] text-muted tabular-nums">{c.latest ? macroValue(c.latest.value, c.unit) : "Chưa có số liệu"}</span>
      </span>
      <span className="flex gap-1">
        <button type="button" className={tool} aria-label={`Đưa ${c.name} lên trước`} disabled={busy || index === 0} onClick={() => onMove(-1)}>↑</button>
        <button type="button" className={tool} aria-label={`Đưa ${c.name} ra sau`} disabled={busy || index === count - 1} onClick={() => onMove(1)}>↓</button>
        <button type="button" className={cx(tool, "hover:enabled:border-neg/60 hover:enabled:text-neg")} aria-label={`Bỏ thẻ ${c.name}`}
          disabled={busy || count === 1} onClick={onRemove}>×</button>
      </span>
    </div>
  );
}

/** Dòng "Thêm chỉ số" cuối danh sách: mở danh sách chỉ số trong danh mục chưa có trên trang. */
function AddRow({ options, busy, onAdd }: { options: MacroOverview["catalog"]; busy: boolean; onAdd: (key: string) => void }) {
  const [open, setOpen] = useState(false);
  if (!options.length) return null;
  if (!open)
    return (
      <button type="button" disabled={busy} onClick={() => setOpen(true)}
        className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-line-strong text-sm text-fg-2 transition-colors hover:border-macro hover:text-fg disabled:cursor-progress">
        <PlusIcon className="size-4" />
        Thêm chỉ số
      </button>
    );
  return (
    <div role="group" aria-label="Chọn chỉ số để thêm" className="flex min-w-0 flex-col gap-2 rounded-lg border border-dashed border-macro/60 bg-surface p-3">
      <span className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold">Thêm chỉ số</span>
        <button type="button" className={tool} aria-label="Đóng danh sách" onClick={() => setOpen(false)}>×</button>
      </span>
      <ul className="m-0 flex max-h-72 list-none flex-col gap-1 overflow-y-auto p-0">
        {options.map((o) => (
          <li key={o.key}>
            <button type="button" disabled={busy} onClick={() => { onAdd(o.key); setOpen(false); }}
              className="flex w-full cursor-pointer flex-col gap-0.5 rounded-md px-2 py-2 text-left transition-colors hover:bg-raised disabled:cursor-progress">
              <span className="text-sm text-fg">{o.name}</span>
              <span className="text-xs text-muted">{o.desc}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Ô thống kê dưới biểu đồ: nhãn, số lớn đều cột, kỳ của số. */
function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-md border border-line bg-sunken px-3 py-2.5">
      <span className="text-[11px] text-muted">{label}</span>
      <span className={cx("truncate font-mono text-base leading-tight font-semibold tabular-nums", tone ?? "text-fg")}>{value}</span>
      <span className="min-h-4 font-mono text-[11px] text-muted tabular-nums">{sub}</span>
    </div>
  );
}

/** Tháng cuối của khoảng mặc định: kỳ mới nhất; chỉ số giữ mức (lãi suất điều hành) thì tới tháng đang xem, vì kỳ là
 *  ngày áp dụng lần đổi gần nhất (06/2023) còn mức vẫn giữ tới nay. */
const lastMonth = (c: MacroIndicator, asOf: string) => (c.latest ? (c.step ? asOf : c.latest.period).slice(0, 7) : null);

/** Khoảng của nút chọn nhanh. Theo năm: bắt đầu từ tháng 1 để năm đầu đủ kỳ (10 năm = 10 năm dương lịch, gồm năm hiện tại). */
function presetRange(id: PresetId, m: Mode, last: string | null): { start?: string; end?: string } {
  const months = PRESETS.find((p) => p.id === id)?.months;
  if (!months || !last) return {};
  const start = m === "year" ? `${Number(last.slice(0, 4)) - months / 12 + 1}-01` : monthsBack(last, months);
  return { start, end: last };
}

/** Khung biểu đồ của chỉ số đang chọn. Giữ nguyên khi đổi chỉ số (không dựng lại): cách xem và khoảng thời gian người
 *  dùng chọn áp luôn cho chỉ số mới để so sánh cùng khung; trong lúc tải, biểu đồ cũ làm mờ thay vì nháy khung trống. */
function SeriesPanel({ c, asOf, fill, rid }: { c: MacroIndicator; asOf: string; fill?: boolean; rid: string }) {
  const last = lastMonth(c, asOf);
  const [mode, setMode] = useState<Mode>("month");
  const [preset, setPreset] = useState<PresetId | null>("5y");
  const [custom, setCustom] = useState<{ start?: string; end?: string }>({});
  const [retry, setRetry] = useState(0);
  const range = preset ? presetRange(preset, mode, last) : custom;
  const want = `${c.key}|${mode}|${range.start ?? ""}|${range.end ?? ""}`;
  const [loaded, setLoaded] = useState<{ want: string; data: MacroSeries } | null>(null);
  const [error, setError] = useState<{ want: string; text: string } | null>(null);

  useEffect(() => {
    const ctl = new AbortController();
    const [key, m, start, end] = want.split("|");
    getMacroSeries(key, { mode: m as Mode, start: start || undefined, end: end || undefined }, ctl.signal)
      .then((data) => { setLoaded({ want, data }); setError(null); })
      .catch((err: unknown) => {
        if (ctl.signal.aborted) return;
        setError({ want, text: err instanceof ApiError ? err.message : "Không tải được chuỗi số liệu" });
      });
    return () => ctl.abort();
  }, [want, retry]);

  function setMonth(which: "start" | "end", value: string) {
    if (!/^\d{4}-\d{2}$/.test(value)) return;
    setCustom({ ...range, [which]: value });
    setPreset(null);
  }

  const s = loaded?.data ?? null;
  const stale = loaded?.want !== want;
  const failed = error?.want === want ? error.text : null;
  const freq = s?.freq === "Q" ? "Q" : "M";
  const st = s?.stats;
  const period = (p: string) => macroPeriod(p, freq);
  const monthInput = "h-10 cursor-pointer rounded-md border border-line bg-sunken px-2 font-mono text-[13px] text-fg tabular-nums sm:h-8";
  const note = macroNote(c);
  const changeLabel = preset === "1y" ? "Thay đổi 12 tháng" : preset && preset !== "all"
    ? `Thay đổi ${PRESETS.find((p) => p.id === preset)?.name}` : "Thay đổi trong khoảng";

  return (
    <Card labelledBy={`${rid}-chart-h`} className={cx("gap-4", fill && "h-full")}>
      {/* Đầu khung: tên, mô tả, nguồn bên trái; số mới nhất và thay đổi bên phải */}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 flex-1 basis-72 flex-col gap-1">
          <h2 id={`${rid}-chart-h`} className="m-0 flex items-center gap-2 text-lg font-semibold text-fg">{c.name}{c.fresh && <NewBadge />}</h2>
          <p className="m-0 max-w-[68ch] text-xs leading-relaxed text-muted">{c.desc}</p>
          {c.latest && (
            <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-faint tabular-nums">
              {note && <span className="rounded-full border border-macro/40 bg-macro/10 px-2 py-0.5 text-[11px] text-macro">{note}</span>}
              <span>Nguồn: {c.source} · công bố {c.latest.published_est ? "khoảng " : ""}{fmtDate(c.latest.published)}</span>
            </p>
          )}
        </div>
        {c.latest && (
          <div className="flex shrink-0 flex-col gap-1 sm:items-end sm:text-right">
            <span className="font-mono text-[28px] leading-8 font-semibold tracking-tight text-fg tabular-nums">{macroValue(c.latest.value, c.unit)}</span>
            <span className="flex items-center gap-2 text-[11px] text-muted tabular-nums">
              {c.step ? `Từ ${fmtDate(c.latest.period)}` : macroPeriodLong(c.latest.period, c.freq)}
              <ChangeBadge c={c.change} kind={c.change_kind} unit={c.unit} />
            </span>
          </div>
        )}
      </div>

      {/* Thanh công cụ một hàng: khoảng thời gian, cách xem, khoảng tự chọn; xuống dòng khi hẹp */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-y border-line py-2.5">
        <Segmented id={`${rid}-preset`} label="Khoảng thời gian" size="sm" value={preset ?? ("" as PresetId)} onChange={setPreset}
          items={PRESETS.map((o) => ({ key: o.id, label: o.label, ariaLabel: o.name }))} />
        <Segmented id={`${rid}-mode`} label="Cách xem" size="sm" value={mode} onChange={setMode}
          items={[{ key: "month", label: `Theo ${c.freq === "Q" ? "quý" : "tháng"}` }, { key: "year", label: "Theo năm" }]} />
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted wide:ml-auto">
          <label className="flex items-center gap-1.5">
            Từ
            <MonthSelect label="Từ kỳ" className={monthInput} value={s?.start ?? range.start ?? ""} min={s?.available.first ?? undefined}
              max={s?.available.last ?? undefined} onChange={(v) => setMonth("start", v)} />
          </label>
          <label className="flex items-center gap-1.5">
            đến
            <MonthSelect label="Đến kỳ" className={monthInput} value={s?.end ?? range.end ?? ""} min={s?.available.first ?? undefined}
              max={s?.available.last ?? undefined} onChange={(v) => setMonth("end", v)} />
          </label>
        </div>
      </div>

      {failed ? (
        <div role="alert" className={cx("flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-neg/40 text-center",
          fill ? "min-h-[280px] flex-1" : "h-[300px] sm:h-[380px]")}>
          <p className="m-0 text-sm text-neg">{failed}</p>
          <Button variant="ghost" className="h-9 px-3 text-[13px]" onClick={() => setRetry((n) => n + 1)}>Tải lại biểu đồ</Button>
        </div>
      ) : s ? (
        <div aria-busy={stale} className={cx("flex flex-col gap-4 transition-opacity", fill && "min-h-0 flex-1", stale && "pointer-events-none opacity-50")}>
          <MacroChart data={s} fill={fill} />
          {st ? (
            <div className="grid grid-cols-2 gap-2 wide:grid-cols-4">
              <Stat label="Kỳ mới nhất" value={macroValue(st.last.value, s.unit)} sub={period(st.last.period)} />
              <Stat label="Cao nhất" value={macroValue(st.max.value, s.unit)} sub={period(st.max.period)} />
              <Stat label="Thấp nhất" value={macroValue(st.min.value, s.unit)} sub={period(st.min.period)} />
              <Stat label={changeLabel} value={macroChange(st.change, s.change_kind, s.unit)} sub={`từ ${period(st.first.period)}`}
                tone={st.change == null || st.change === 0 ? "text-fg" : st.change > 0 ? "text-pos" : "text-neg"} />
            </div>
          ) : (
            <div aria-hidden="true" className="grid grid-cols-2 gap-2 wide:grid-cols-4">
              {[0, 1, 2, 3].map((i) => <div key={i} className="h-[74px] rounded-md border border-dashed border-line" />)}
            </div>
          )}
          {mode === "year" && (
            <p className="m-0 text-xs text-muted">
              Mỗi năm là {YEAR_AGG[s.year_agg]}, chỉ tính các kỳ nằm trong khoảng đã chọn.
              {st?.partial_excluded && " Cao nhất, thấp nhất và thay đổi chỉ tính năm đủ kỳ."}
            </p>
          )}
        </div>
      ) : (
        <div className={cx("flex flex-col gap-4", fill && "min-h-0 flex-1")}>
          <Skeleton className={fill ? "min-h-[280px] flex-1" : "h-[300px] sm:h-[380px]"} />
          <div className="grid grid-cols-2 gap-2 wide:grid-cols-4">
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[74px]" />)}
          </div>
        </div>
      )}
    </Card>
  );
}

export function MacroView({ data: initial }: { data: MacroOverview }) {
  const [d, setD] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Mặc định chỉ số đầu tiên có diễn biến (ít nhất hai kỳ): tỷ giá trung tâm mới đồng bộ vài ngày thì chưa có biểu đồ
  const first = useMemo(() => d.indicators.find((c) => c.spark.length > 1) ?? d.indicators.find((c) => c.latest) ?? d.indicators[0], [d]);
  const [key, setKey] = useState(first?.key);
  const selected = d.indicators.find((c) => c.key === key) ?? first;
  const empty = d.indicators.every((c) => !c.latest);
  const title = d.region === "vn" ? "Vĩ mô Việt Nam" : "Thế giới";
  const cards = d.layout.cards;
  const options = d.catalog.filter((o) => !cards.includes(o.key));
  // chip của thẻ tín hiệu, dòng lịch: chỉ các chỉ số đang có thẻ và có số (người dùng có thể đã bỏ thẻ mặc định)
  const byKey = useMemo(() => new Map(d.indicators.filter((c) => c.latest).map((c) => [c.key, c])), [d]);
  const charted = useMemo(() => new Set(byKey.keys()), [byKey]);
  const latestPeriod = useMemo(() => macroLatestPeriod(d.indicators), [d]);
  const withData = d.indicators.filter((c) => c.latest).length;
  // Nhóm của cột trái (giữ thứ tự người dùng xếp trong từng nhóm); nhóm trống thì bỏ
  const groups = useMemo(
    () => GROUP_ORDER.map((g) => ({ g, items: d.indicators.filter((c) => macroGroup(c.key) === g) })).filter((x) => x.items.length),
    [d],
  );

  const wide = useWide();
  const rid = `macro-${d.region}`;   // tiền tố id: hai tab Vĩ mô Việt Nam, Thế giới cùng sống trên một trang
  const params = useSearchParams();
  const [tab, setTab] = useState<MacroTab>(() => {
    const raw = params.get("muc");
    return MACRO_TABS.some((t) => t.key === raw) ? (raw as MacroTab) : "tong-quan";
  });

  /** Đổi tab con, ghi `?muc=` (Tổng quan thì bỏ) để tải lại hay chia sẻ link vẫn mở đúng tab. */
  function choose(t: MacroTab) {
    setTab(t);
    const q = new URLSearchParams(window.location.search);
    if (t === "tong-quan") q.delete("muc"); else q.set("muc", t);
    window.history.replaceState(window.history.state, "", q.size ? `${window.location.pathname}?${q}` : window.location.pathname);
  }

  /** Đổi tab bằng nút trong nội dung (Xem lịch đầy đủ...): hàng tab đã trôi khỏi màn hình thì cuộn lên đầu khung. */
  function jump(t: MacroTab) {
    choose(t);
    requestAnimationFrame(() => {
      const el = document.getElementById(`${rid}-tabs-top`);
      if (el && el.getBoundingClientRect().top < 0) smoothScrollTo(el);
    });
  }

  /** Chọn từ Tổng quan (thẻ tín hiệu, thẻ chỉ số), Lịch công bố: sang tab Chỉ số rồi cuộn tới đầu khung (màn rộng: danh
   *  sách và biểu đồ cùng hiện) hoặc tới dòng của chỉ số (màn hẹp: biểu đồ mở ngay dưới). */
  function pick(k: string) {
    setKey(k);
    choose("chi-so");
    requestAnimationFrame(() => {
      const el = document.getElementById(wide ? `${rid}-tabs-top` : `${rid}-row-${k}`);
      // màn rộng chỉ cuộn khi hàng tab đã trôi lên khỏi màn hình
      if (el && (!wide || el.getBoundingClientRect().top < 0)) smoothScrollTo(el);
    });
  }

  /** Bấm một dòng: màn rộng biểu đồ đã nằm cạnh nên không cuộn; màn hẹp đưa dòng lên đầu khung nhìn khi biểu đồ mở
   *  ra khuất dưới mép màn hình. */
  function select(k: string, row: HTMLElement) {
    setKey(k);
    if (wide) return;
    requestAnimationFrame(() => {
      const chart = document.getElementById(`${rid}-chart`);
      if (chart && chart.getBoundingClientRect().bottom > window.innerHeight) smoothScrollTo(row);
    });
  }

  const panel = selected?.latest ? (
    <div key="macro-panel" id={`${rid}-chart`} className="min-w-0 wide:h-full">
      <SeriesPanel c={selected} asOf={d.as_of} fill={wide} rid={rid} />
    </div>
  ) : null;

  async function save(next: string[] | null) {
    setBusy(true);
    try {
      setD(await saveMacroLayout(d.region, next));
      setSaveError(null);
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : "Không lưu được bố cục thẻ");
    } finally {
      setBusy(false);
    }
  }

  function move(i: number, by: -1 | 1) {
    const next = [...cards];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    void save(next);
  }

  const emptyCard = (
    <Card>
      <p className="m-0 text-fg-2">Chưa có số liệu vĩ mô trong database.</p>
      <p className="m-0 text-sm text-muted">
        Quản trị viên chạy <code>python scripts/sync_macro.py --backfill 2015</code> để dựng lịch sử (docs/macro.md).
      </p>
    </Card>
  );

  // Tab ẩn vẫn giữ trong cây (`hidden`): biểu đồ, khoảng thời gian đang chọn, chế độ Tùy chỉnh không mất khi đổi tab
  const pane = (t: MacroTab) => ({
    id: `${rid}-panel-${t}`, role: "tabpanel" as const, "aria-labelledby": `${rid}-tab-${t}`,
    className: cx("flex min-w-0 flex-col gap-5 sm:gap-6", tab !== t && "hidden"),
  });

  const row = (c: MacroIndicator) => (
    <div key={c.key} id={`${rid}-row-${c.key}`} className="scroll-mt-16 menu-top:scroll-mt-40">
      <IndicatorRow c={c} selected={c.key === selected?.key} controls={`${rid}-chart`} onSelect={(el) => select(c.key, el)} />
    </div>
  );

  return (
    <main className="flex flex-col gap-4 pb-6 sm:gap-5">
      <TabStatus kind="ok" text={d.updated ? `Số liệu công bố đến ${fmtDate(d.updated)}` : "Chưa có số liệu vĩ mô"} />
      <h1 className="sr-only">{title}</h1>
      <div id={`${rid}-tabs-top`} aria-hidden="true" className="-mb-4 h-0 scroll-mt-0 sm:-mb-5 menu-top:scroll-mt-26" />
      {/* Hàng tab ghim đầu khung khi cuộn (từ 1280px menu trên cùng cao 104px thì ghim ngay dưới); bên phải là kỳ dữ liệu
          mới nhất và số chỉ số đã có số */}
      <div id={`${rid}-tabs`} className="sticky top-0 z-20 -mx-1 bg-bg/90 px-1 backdrop-blur-md menu-top:top-26">
        <UnderlineTabs
          label={`Mục ${title}`}
          tabsClassName="gap-5 overflow-x-auto [scrollbar-width:none] sm:gap-6"
          tabs={MACRO_TABS.map((t) => ({
            key: t.key, label: t.label, active: tab === t.key, id: `${rid}-tab-${t.key}`, controls: `${rid}-panel-${t.key}`,
            onClick: () => choose(t.key),
          }))}
          trailing={latestPeriod && (
            <span className="hidden shrink-0 items-center gap-2 text-xs text-muted tabular-nums md:flex">
              <span className="relative flex size-2">
                <span aria-hidden="true" className="absolute inline-flex size-full rounded-full bg-pos opacity-60 motion-safe:animate-ping" />
                <span aria-hidden="true" className="relative inline-flex size-2 rounded-full bg-pos" />
              </span>
              <span>Mới nhất: <span className="font-semibold text-fg">{latestPeriod}</span></span>
              <span className="text-faint">({withData}/{d.indicators.length} chỉ số có số)</span>
            </span>
          )}
        />
      </div>

      <div {...pane("tong-quan")}>
        {empty ? emptyCard : (
          <>
            {d.summary && <SummaryBlock s={d.summary} cards={byKey} onPick={pick} rid={rid} />}
            <div className="grid grid-cols-1 items-start gap-5 wide:grid-cols-[minmax(0,1fr)_320px]">
              <MetricGrid cards={d.indicators} onPick={pick} rid={rid} onAll={() => jump("chi-so")} />
              {d.calendar && (
                <div className="flex min-w-0 flex-col gap-3 wide:pt-12">
                  <UpcomingWidget cal={d.calendar} charted={charted} onPick={pick} onAll={() => jump("lich")} rid={rid} />
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <div {...pane("chi-so")}>
        {empty ? emptyCard : (
          /* Màn rộng: danh sách theo nhóm bên trái (28%), biểu đồ bên phải nên bấm chỉ số nào cũng thấy biểu đồ ngay.
             Màn hẹp: một cột, biểu đồ chen ngay dưới dòng đang chọn (cùng key nên không dựng lại).
             Tùy chỉnh sửa ngay trong danh sách phẳng theo thứ tự (đưa lên, đưa xuống, bỏ, thêm ở cuối); biểu đồ giữ nguyên. */
          <section aria-labelledby={`${rid}-cards-h`} className="grid grid-cols-1 items-start gap-4 wide:grid-cols-[minmax(300px,28%)_minmax(0,1fr)] wide:items-stretch">
            <div className="flex min-w-0 flex-col gap-2 rounded-lg border border-line bg-surface p-2">
              <div className="flex min-h-10 items-center justify-between gap-2 px-1.5">
                <h2 id={`${rid}-cards-h`} className="m-0 text-sm font-semibold">Chỉ số chính</h2>
                {editing ? (
                  <span className="flex items-center gap-1.5">
                    <Button variant="ghost" className="h-9 px-2.5 text-[13px]" disabled={busy || !d.layout.custom} onClick={() => void save(null)}>
                      Khôi phục mặc định
                    </Button>
                    <Button className="h-9 px-3 text-[13px]" onClick={() => { setEditing(false); setSaveError(null); }}>Xong</Button>
                  </span>
                ) : (
                  <Button variant="ghost" className="h-9 px-3 text-[13px]" onClick={() => setEditing(true)}>Tùy chỉnh</Button>
                )}
              </div>
              {/* Màn rộng biểu đồ đã nằm cạnh nên bỏ dòng gợi ý chọn chỉ số */}
              <p className={cx("m-0 px-1.5 text-xs text-muted", !editing && "wide:hidden")}>
                {editing
                  ? "Đưa lên, đưa xuống, bỏ hoặc thêm chỉ số; thay đổi được lưu ngay"
                  : `Chọn một chỉ số để xem biểu đồ ${wide ? "bên phải" : "ngay bên dưới"}`}
              </p>
              {saveError && <p role="alert" className="m-0 px-1.5 text-sm text-neg">{saveError}</p>}
              <div role="group" aria-label="Danh sách chỉ số" aria-busy={busy} className="flex min-w-0 flex-col gap-1">
                {editing ? (
                  <>
                    {d.indicators.map((c, i) => (
                      <EditRow key={c.key} c={c} index={i} count={d.indicators.length} busy={busy} onMove={(by) => move(i, by)}
                        onRemove={() => void save(cards.filter((k) => k !== c.key))} />
                    ))}
                    <AddRow options={options} busy={busy} onAdd={(k) => void save([...cards, k])} />
                  </>
                ) : groups.map(({ g, items }) => (
                  <div key={g} role="group" aria-labelledby={`${rid}-grp-${g}`} className="flex min-w-0 flex-col gap-0.5">
                    <h3 id={`${rid}-grp-${g}`} className="m-0 flex items-center justify-between px-3.5 pt-2 pb-1 text-[11px] font-semibold text-muted">
                      {GROUP_LABEL[d.region][g]}
                      <span className="font-normal text-faint tabular-nums">{items.length}</span>
                    </h3>
                    {items.flatMap((c) => (!wide && c.key === selected?.key && panel ? [row(c), panel] : [row(c)]))}
                  </div>
                ))}
              </div>
            </div>
            {wide && panel}
          </section>
        )}
      </div>

      <div {...pane("lich")}>
        {d.calendar ? <CalendarBlock cal={d.calendar} cards={charted} onPick={pick} rid={rid} /> : (
          <Card><p className="m-0 text-sm text-muted">Chưa có lịch công bố. Số liệu và lịch sẽ hiện khi quản trị viên đồng bộ nguồn vĩ mô.</p></Card>
        )}
      </div>

      <p className="m-0 text-xs text-faint">
        Số liệu từ NHNN, Cục Thống kê, S&amp;P Global, IMF và FRED, chỉ gồm số đã công bố; ngày công bố ghi &ldquo;khoảng&rdquo; là
        ước tính khi dựng lịch sử. Trang chỉ mô tả diễn biến, không phải khuyến nghị đầu tư.
      </p>
    </main>
  );
}
