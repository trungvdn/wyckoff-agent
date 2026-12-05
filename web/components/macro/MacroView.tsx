"use client";

// Trang Vĩ mô Việt Nam / Thế giới (#83, docs/macro.md#giao-diện): danh sách chỉ số bên trái, biểu đồ của chỉ số đang
// chọn dính bên phải (màn hẹp: mở ngay dưới dòng được bấm), với khoảng thời gian (12 tháng, 3, 5, 10 năm, tất cả, hoặc tháng bắt đầu / kết thúc) và cách xem theo tháng / năm.
// Mọi con số do API tính; trang chỉ mô tả diễn biến, không gắn tốt xấu cho chiều tăng giảm.
// "Tùy chỉnh" (đầu danh sách): thêm, bỏ, đổi chỗ chỉ số ngay trong danh sách, lưu theo tài khoản sau mỗi thao tác. "Tóm tắt kỳ này" (bước 4): vài câu do LLM viết từ số của API, đã kiểm tra mọi con số ở server.
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { TabStatus } from "@/components/layout/TabStatus";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, cx } from "@/components/ui/Card";
import { PlusIcon } from "@/components/ui/Icons";
import { Skeleton } from "@/components/ui/Skeleton";
import { UnderlineTabs } from "@/components/ui/UnderlineTabs";
import { ApiError, getMacroSeries, saveMacroLayout } from "@/lib/api";
import { smoothScrollTo } from "@/lib/scroll";
import { fmtDate } from "@/lib/format";
import { macroChange, macroNote, macroPeriod, macroPeriodLong, macroValue } from "@/lib/macro";
import type { MacroCalendar, MacroCalendarEntry, MacroIndicator, MacroOverview, MacroSeries, MacroSummary, MacroSummaryPoint } from "@/lib/types";
import { MacroChart } from "./MacroChart";

type Mode = "month" | "year";
type PresetId = "1y" | "3y" | "5y" | "10y" | "all";

/** Tab con của trang (`?muc=`): Tổng quan mặc định. */
const MACRO_TABS = [
  { key: "tong-quan", label: "Tổng quan" },
  { key: "chi-so", label: "Chỉ số" },
  { key: "lich", label: "Lịch công bố" },
] as const;
type MacroTab = (typeof MACRO_TABS)[number]["key"];

const PRESETS: { id: PresetId; label: string; months?: number }[] = [
  { id: "1y", label: "12 tháng", months: 12 },
  { id: "3y", label: "3 năm", months: 36 },
  { id: "5y", label: "5 năm", months: 60 },
  { id: "10y", label: "10 năm", months: 120 },
  { id: "all", label: "Tất cả" },
];

const YEAR_AGG = { avg: "bình quân các kỳ trong năm", end: "số cuối năm", sum: "tổng các kỳ trong năm" } as const;

/** Tháng YYYY-MM lùi `months - 1` tháng từ tháng cuối (khoảng gồm cả tháng cuối). */
function monthsBack(last: string, months: number): string {
  const d = new Date(Date.UTC(Number(last.slice(0, 4)), Number(last.slice(5, 7)) - 1, 1));
  d.setUTCMonth(d.getUTCMonth() - (months - 1));
  return d.toISOString().slice(0, 7);
}

/** Màu theo dấu của mức thay đổi: dương xanh, âm đỏ, bằng 0 hoặc thiếu giữ màu xám (chỉ tô màu, không đánh giá tốt xấu). */
const changeTone = (c: number | null | undefined) => (c == null || c === 0 ? "text-muted" : c > 0 ? "text-pos" : "text-neg");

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

function Spark({ values, label, compact }: { values: number[]; label: string; compact?: boolean }) {
  if (values.length < 2) return null;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${28 - ((v - lo) / span) * 24}`).join(" ");
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" role="img" aria-label={label} className={compact ? "h-7 w-16 shrink-0 max-[360px]:hidden" : "h-9 w-24 min-w-10 shrink self-center"}>
      <polyline points={pts} fill="none" className="stroke-macro" strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

/** Dòng chỉ số trong danh sách bên trái (kiểu bảng theo dõi): tên và kỳ, đường diễn biến, giá trị và thay đổi.
 *  Ghi chú diễn biến và nguồn nằm ở đầu khung biểu đồ để dòng gọn. Màn hẹp: biểu đồ mở ngay dưới dòng đang chọn. */
function IndicatorRow({ c, selected, onSelect, controls, toggle = true }: {
  c: MacroIndicator; selected: boolean; onSelect: (el: HTMLElement) => void;
  /** id khung biểu đồ mà dòng điều khiển (tab Chỉ số) */
  controls?: string;
  /** false ở tab Tổng quan: dòng là nút mở tab Chỉ số, không phải nút bật tắt */
  toggle?: boolean;
}) {
  const word = c.freq === "Q" ? "quý" : "tháng";
  return (
    <button
      type="button"
      aria-pressed={toggle ? selected : undefined}
      aria-controls={controls}
      disabled={!c.latest}
      onClick={(e) => onSelect(e.currentTarget)}
      className={cx(
        "grid w-full scroll-mt-4 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 rounded-lg border px-3.5 py-1.5 text-left transition-colors menu-top:scroll-mt-20",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-macro",
        !c.latest
          ? "cursor-not-allowed border-line bg-surface opacity-60"
          : selected
            ? "cursor-pointer border-macro/60 bg-raised shadow-[inset_3px_0_0_var(--color-macro)]"
            : "cursor-pointer border-line bg-surface hover:border-line-strong hover:bg-raised/60",
      )}
    >
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className={cx("text-sm leading-snug font-semibold", selected ? "text-fg" : "text-fg-2")}>{c.name}</span>
        <span className="text-[11px] text-muted">
          {c.latest ? (c.step ? `Áp dụng từ ${fmtDate(c.latest.period)}` : macroPeriodLong(c.latest.period, c.freq)) : "Chưa có số liệu"}
        </span>
      </span>
      {c.latest ? (
        <>
          <Spark values={c.spark} label={`Diễn biến ${c.spark.length} ${word} gần nhất của ${c.name}`} compact />
          <span className="flex flex-col items-end gap-0.5 text-right">
            <span className="font-mono text-base leading-tight font-semibold whitespace-nowrap tabular-nums text-fg">{macroValue(c.latest.value, c.unit)}</span>
            <span className={cx("font-mono text-[11px] whitespace-nowrap tabular-nums", changeTone(c.change))}>
              {macroChange(c.change, c.change_kind, c.unit)}
            </span>
          </span>
        </>
      ) : (
        <span className="col-span-2" />
      )}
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
      className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 rounded-xl border border-dashed border-line-strong bg-surface py-2.5 pr-2.5 pl-3">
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
        className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong text-sm text-fg-2 transition-colors hover:border-macro hover:text-fg disabled:cursor-progress">
        <PlusIcon className="size-4" />
        Thêm chỉ số
      </button>
    );
  return (
    <div role="group" aria-label="Chọn chỉ số để thêm" className="flex min-w-0 flex-col gap-2 rounded-xl border border-dashed border-macro/60 bg-surface p-3">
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

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-lg bg-raised px-3 py-2">
      <span className="text-xs text-muted">{label}</span>
      <span className="font-mono text-[15px] font-semibold tabular-nums">{value}</span>
      {sub && <span className="font-mono text-[11px] text-muted tabular-nums">{sub}</span>}
    </div>
  );
}

const toggle = (on: boolean) =>
  cx(
    "h-11 cursor-pointer rounded-md border px-2.5 text-[13px] whitespace-nowrap transition-colors sm:h-8",
    on ? "border-macro bg-raised font-semibold text-fg" : "border-line-strong text-fg-2 hover:border-muted",
  );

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
function SeriesPanel({ c, asOf, fill }: { c: MacroIndicator; asOf: string; fill?: boolean }) {
  const last = lastMonth(c, asOf);
  const [mode, setMode] = useState<Mode>("month");
  const [preset, setPreset] = useState<PresetId | null>("5y");
  const [custom, setCustom] = useState<{ start?: string; end?: string }>({});
  const range = preset ? presetRange(preset, mode, last) : custom;
  const want = `${c.key}|${mode}|${range.start ?? ""}|${range.end ?? ""}`;
  const [loaded, setLoaded] = useState<{ want: string; data: MacroSeries } | null>(null);
  const [error, setError] = useState<{ want: string; text: string } | null>(null);

  useEffect(() => {
    const ctl = new AbortController();
    const [key, m, start, end] = want.split("|");
    getMacroSeries(key, { mode: m as Mode, start: start || undefined, end: end || undefined }, ctl.signal)
      .then((data) => setLoaded({ want, data }))
      .catch((err: unknown) => {
        if (ctl.signal.aborted) return;
        setError({ want, text: err instanceof ApiError ? err.message : "Không tải được chuỗi số liệu" });
      });
    return () => ctl.abort();
  }, [want]);

  function chooseMode(m: Mode) {
    setMode(m);
  }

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
  const monthInput = "h-11 rounded-md border border-line-strong bg-surface px-2 font-mono text-[13px] text-fg sm:h-8";
  const note = macroNote(c);

  return (
    <Card labelledBy="macro-chart-h" className={cx("gap-4", fill && "h-full")}>
      <CardHeader className="items-start">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id="macro-chart-h" className="m-0 text-base font-semibold text-fg">{c.name}</h2>
          <p className="m-0 text-xs text-muted">{c.desc}</p>
          {c.latest && (
            <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-faint">
              {note && <span className="rounded-full border border-macro/40 bg-macro/10 px-2 py-0.5 text-[11px] text-macro">{note}</span>}
              <span>Nguồn: {c.source} · công bố {c.latest.published_est ? "khoảng " : ""}{fmtDate(c.latest.published)}</span>
            </p>
          )}
        </div>
        <div role="group" aria-label="Cách xem" className="flex shrink-0 gap-1">
          <button type="button" aria-pressed={mode === "month"} onClick={() => chooseMode("month")} className={toggle(mode === "month")}>
            Theo {c.freq === "Q" ? "quý" : "tháng"}
          </button>
          <button type="button" aria-pressed={mode === "year"} onClick={() => chooseMode("year")} className={toggle(mode === "year")}>
            Theo năm
          </button>
        </div>
      </CardHeader>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div role="group" aria-label="Khoảng thời gian" className="grid grid-cols-5 gap-1 max-sm:w-full sm:flex">
          {PRESETS.map((o) => (
            <button key={o.id} type="button" aria-pressed={preset === o.id} onClick={() => setPreset(o.id)} className={toggle(preset === o.id)}>
              {o.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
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
        <p role="alert" className="m-0 text-sm text-neg">{failed}</p>
      ) : s ? (
        <div aria-busy={stale} className={cx("flex flex-col gap-4 transition-opacity", fill && "min-h-0 flex-1", stale && "pointer-events-none opacity-50")}>
          <MacroChart data={s} fill={fill} />
          {st && (
            <div className="grid grid-cols-2 gap-2 wide:grid-cols-4">
              <Stat label="Kỳ cuối" value={macroValue(st.last.value, s.unit)} sub={period(st.last.period)} />
              <Stat label="Cao nhất" value={macroValue(st.max.value, s.unit)} sub={period(st.max.period)} />
              <Stat label="Thấp nhất" value={macroValue(st.min.value, s.unit)} sub={period(st.min.period)} />
              <Stat label="Thay đổi trong khoảng" value={macroChange(st.change, s.change_kind, s.unit)} sub={`từ ${period(st.first.period)}`} />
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
        <Skeleton className={fill ? "min-h-[280px] flex-1" : "h-[300px] sm:h-[380px]"} />
      )}
    </Card>
  );
}

// Số trong câu tóm tắt (giá trị, thay đổi, ngày, kỳ) in đậm hơn để mắt bắt được; chỉ đổi cách hiển thị, không tính gì.
const SUMMARY_NUM = /\b[IV]+\/\d{4}\b|[+\-−]?\d[\d.,/]*(?:\s?(?:%|điểm %|tỷ USD|đồng|USD\/thùng))?/g;

function Highlight({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let at = 0;
  for (const m of text.matchAll(SUMMARY_NUM)) {
    if (m.index > at) parts.push(text.slice(at, m.index));
    parts.push(<span key={m.index} className="font-medium text-fg tabular-nums">{m[0]}</span>);
    at = m.index + m[0].length;
  }
  parts.push(text.slice(at));
  return <>{parts}</>;
}

// Nhãn sắc thái ở đầu mỗi ý: chữ luôn đi kèm màu để không chỉ dựa vào màu; "neutral" là bản theo mẫu, chỉ nêu số
const TONE: Record<MacroSummaryPoint["tone"], { label: string; cls: string }> = {
  positive: { label: "Tích cực", cls: "border-pos/40 bg-pos/10 text-pos" },
  cautious: { label: "Thận trọng", cls: "border-ref/40 bg-ref/10 text-ref" },
  stable: { label: "Ổn định", cls: "border-macro/40 bg-macro/10 text-macro" },
  event: { label: "Sự kiện", cls: "border-line-strong bg-raised text-fg-2" },
  neutral: { label: "Số liệu", cls: "border-line-strong bg-raised text-fg-2" },
};

function SummaryPoint({ p }: { p: MacroSummaryPoint }) {
  const tone = TONE[p.tone] ?? TONE.neutral;
  return (
    <li className="flex min-w-0 flex-col gap-2 rounded-lg bg-raised px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span className={cx("inline-flex h-5 items-center rounded-full border px-2 text-[11px] font-semibold", tone.cls)}>{tone.label}</span>
        {p.headline
          ? <span className="text-xs text-muted">{p.label}</span>
          : <h3 className="m-0 text-[13px] font-semibold text-fg">{p.label}</h3>}
      </div>
      {p.headline && <h3 className="m-0 text-[15px] leading-snug font-semibold text-fg">{p.headline}</h3>}
      <p className="m-0 text-sm leading-relaxed text-fg-2"><Highlight text={p.text} /></p>
    </li>
  );
}

/** Tóm tắt kỳ này: viết theo các thẻ mặc định của vùng tại ngày `day`; bản theo mẫu khi không dùng được LLM.
 *  Mỗi câu một dòng (hai cột trên màn hình rộng); chip chỉ số được nhắc chọn thẻ đó và cuộn tới biểu đồ. */
/** `pinned`: chỉ số luôn có nút xem biểu đồ ở đầu dãy (lãi suất tái cấp vốn, Fed), dù tóm tắt có nhắc tới hay không. */
function SummaryBlock({ s, names, pinned, onPick }: { s: MacroSummary; names: Map<string, string>; pinned: string; onPick: (key: string) => void }) {
  const picks = [...new Set([pinned, ...s.indicators])].filter((k) => names.has(k));
  return (
    <Card labelledBy="macro-summary-h" className="gap-4">
      <CardHeader className="items-baseline">
        <h2 id="macro-summary-h" className="m-0 text-base font-semibold">Tóm tắt kỳ này</h2>
        <span className="text-xs text-muted">Cập nhật {fmtDate(s.day)}</span>
      </CardHeader>
      {s.points?.length ? (
        <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 md:grid-cols-2 xl:grid-cols-4">
          {s.points.map((p) => <SummaryPoint key={p.topic} p={p} />)}
        </ul>
      ) : (
        <ul className="m-0 grid list-none grid-cols-1 gap-x-8 gap-y-3 p-0 wide:grid-cols-2">
          {s.sentences.map((t, i) => (
            <li key={i} className="border-l-2 border-macro/60 pl-3 text-sm leading-relaxed text-fg-2">
              <Highlight text={t} />
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-col gap-2 border-t border-line pt-3 sm:flex-row sm:items-center sm:justify-between">
        {picks.length > 0 ? (
          <div role="group" aria-label="Xem biểu đồ chỉ số được nhắc" className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs text-muted">Xem biểu đồ:</span>
            {picks.map((k) => (
              <button key={k} type="button" onClick={() => onPick(k)}
                className="inline-flex items-center rounded-full border border-line px-2.5 py-1 text-xs text-fg-2 max-sm:h-10 max-sm:px-3 hover:border-macro hover:text-fg focus-visible:outline-2 focus-visible:outline-macro">
                {names.get(k)}
              </button>
            ))}
          </div>
        ) : <span />}
      </div>
    </Card>
  );
}

/** Kỳ của dòng lịch: "Tháng 11/2026", "Quý IV/2026"; họp FOMC không có kỳ. */
function entryPeriod(e: MacroCalendarEntry): string | null {
  if (!e.period || e.freq === "E") return null;
  return macroPeriodLong(e.period, e.freq);
}

function CalendarRow({ e, onPick }: { e: MacroCalendarEntry; onPick?: () => void }) {
  const period = entryPeriod(e);
  const label = [e.name, period && period.toLowerCase()].filter(Boolean).join(" ");
  const body = (
    <>
      <span className="flex w-20 shrink-0 flex-col gap-0.5">
        <span className="font-mono text-[13px] font-semibold tabular-nums text-fg">{fmtDate(e.date)}</span>
        {e.days != null && (
          <span className="text-[11px] text-muted">{e.days === 0 ? "Hôm nay" : `còn ${e.days} ngày`}</span>
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="text-sm text-fg">{e.name}</span>
          {period && <span className="text-xs text-muted">{period}</span>}
        </span>
        {e.note && <span className="text-xs text-fg-2">{e.note}</span>}
        <span className="text-[11px] text-faint">
          {e.source} · {e.status === "published"
            ? (e.estimated ? "Ngày công bố ước tính" : "Đã công bố")
            : e.estimated ? "Dự kiến khoảng" : "Lịch chính thức"}
        </span>
      </span>
      {e.status && (
        <span className="flex shrink-0 flex-col items-end gap-0.5 text-right">
          {e.status === "published" && e.unit ? (
            <>
              <span className="font-mono text-sm font-semibold tabular-nums">{macroValue(e.value, e.unit)}</span>
              {e.change_kind && (
                <span className={cx("font-mono text-[11px] tabular-nums", changeTone(e.change))}>{macroChange(e.change, e.change_kind, e.unit)}</span>
              )}
            </>
          ) : (
            <span className="rounded-full border border-line px-2 py-0.5 text-xs text-fg-2">
              {e.status === "missing" ? "Chưa có số" : "Đã họp"}
            </span>
          )}
        </span>
      )}
    </>
  );
  const row = "flex w-full items-start gap-3 rounded-md px-2 py-2.5 text-left";
  return (
    <li className="border-b border-line last:border-b-0">
      {onPick ? (
        <button type="button" onClick={onPick} aria-label={`${label}, ngày ${fmtDate(e.date)}: xem biểu đồ`}
          className={cx(row, "cursor-pointer transition-colors hover:bg-raised focus-visible:outline-2 focus-visible:outline-macro")}>
          {body}
        </button>
      ) : (
        <div className={row}>{body}</div>
      )}
    </li>
  );
}

/** Lịch công bố: kỳ sắp có số (ngày chính thức hoặc ước tính theo lịch quen thuộc của nguồn) và số vừa công bố.
 *  Không có số dự báo; dòng có thẻ trên trang thì bấm để xem biểu đồ của chỉ số đó. */
function CalendarBlock({ cal, cards, onPick }: { cal: MacroCalendar; cards: Set<string>; onPick: (key: string) => void }) {
  const pickFor = (e: MacroCalendarEntry) => (e.card && cards.has(e.card) ? () => onPick(e.card as string) : undefined);
  const list = (id: string, title: string, items: MacroCalendarEntry[], empty: string) => (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-1">
      <h3 id={id} className="m-0 text-sm font-semibold text-fg-2">{title}</h3>
      {items.length ? (
        <ul className="m-0 list-none p-0">
          {items.map((e) => <CalendarRow key={`${e.item}-${e.date}-${e.status ?? "up"}`} e={e} onPick={pickFor(e)} />)}
        </ul>
      ) : (
        <p className="m-0 py-2 text-sm text-muted">{empty}</p>
      )}
    </section>
  );
  return (
    <Card labelledBy="macro-calendar-h" className="gap-4">
      <CardHeader className="items-baseline">
        <h2 id="macro-calendar-h" className="m-0 text-base font-semibold">Lịch công bố</h2>
        <span className="text-xs text-muted">Ngày &ldquo;dự kiến khoảng&rdquo; ước tính theo lịch quen thuộc của cơ quan công bố</span>
      </CardHeader>
      <div className="grid grid-cols-1 gap-x-8 gap-y-4 wide:grid-cols-2">
        {list("macro-cal-up", `Sắp công bố (${cal.ahead} ngày tới)`, cal.upcoming, "Không có kỳ nào sắp công bố.")}
        {list("macro-cal-recent", `Vừa công bố (${cal.back} ngày qua)`, cal.recent, "Không có số mới.")}
      </div>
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
  // chip của khối tóm tắt: chỉ các chỉ số đang có thẻ (người dùng có thể đã bỏ thẻ mặc định)
  const names = useMemo(() => new Map(d.indicators.filter((c) => c.latest).map((c) => [c.key, c.name])), [d]);
  // dòng lịch bấm được khi chỉ số có thẻ và có số trên trang
  const charted = useMemo(() => new Set(names.keys()), [names]);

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

  /** Chọn từ Tổng quan (tóm tắt, chỉ số), Lịch công bố: sang tab Chỉ số rồi cuộn tới hàng tab (màn rộng: danh sách và
   *  biểu đồ cùng hiện) hoặc tới dòng của chỉ số (màn hẹp: biểu đồ mở ngay dưới). */
  function pick(k: string) {
    setKey(k);
    choose("chi-so");
    requestAnimationFrame(() => {
      const el = document.getElementById(wide ? `${rid}-tabs` : `${rid}-row-${k}`);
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
      <SeriesPanel c={selected} asOf={d.as_of} fill={wide} />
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
  const upcoming = d.calendar?.upcoming.slice(0, 5) ?? [];

  // Tab ẩn vẫn giữ trong cây (`hidden`): biểu đồ, khoảng thời gian đang chọn, chế độ Tùy chỉnh không mất khi đổi tab
  const pane = (t: MacroTab) => ({
    id: `${rid}-panel-${t}`, role: "tabpanel" as const, "aria-labelledby": `${rid}-tab-${t}`,
    className: cx("flex min-w-0 flex-col gap-4 sm:gap-5", tab !== t && "hidden"),
  });

  return (
    <main className="flex flex-col gap-4 pb-6 sm:gap-5">
      <TabStatus kind="ok" text={d.updated ? `Số liệu công bố đến ${fmtDate(d.updated)}` : "Chưa có số liệu vĩ mô"} />
      <h1 className="sr-only">{title}</h1>
      {/* Hàng tab con kiểu gạch chân như tab Đặt lệnh: Tổng quan (tóm tắt, ảnh nhanh chỉ số, sắp công bố), Chỉ số (danh
          sách và biểu đồ, Tùy chỉnh), Lịch công bố */}
      <div id={`${rid}-tabs`} className="scroll-mt-4 menu-top:scroll-mt-20">
        <UnderlineTabs
          label={`Mục ${title}`}
          tabsClassName="gap-5 overflow-x-auto [scrollbar-width:none] sm:gap-6"
          tabs={MACRO_TABS.map((t) => ({
            key: t.key, label: t.label, active: tab === t.key, id: `${rid}-tab-${t.key}`, controls: `${rid}-panel-${t.key}`,
            onClick: () => choose(t.key),
          }))}
        />
      </div>

      <div {...pane("tong-quan")}>
        {empty ? emptyCard : (
          <>
            {d.summary && <SummaryBlock s={d.summary} names={names} pinned={d.region === "vn" ? "vn_refi_rate" : "us_fed_rate"} onPick={pick} />}
            <div className="grid grid-cols-1 items-start gap-4 sm:gap-5 wide:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
              <Card labelledBy={`${rid}-snap-h`} className="gap-3">
                <CardHeader className="items-baseline">
                  <h2 id={`${rid}-snap-h`} className="m-0 text-base font-semibold">Chỉ số chính</h2>
                  <button type="button" onClick={() => choose("chi-so")}
                    className="inline-flex min-h-9 cursor-pointer items-center text-[13px] font-medium text-macro hover:underline">
                    Xem biểu đồ →
                  </button>
                </CardHeader>
                <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                  {d.indicators.map((c) => (
                    <IndicatorRow key={c.key} c={c} selected={false} toggle={false} onSelect={() => pick(c.key)} />
                  ))}
                </div>
              </Card>
              {d.calendar && (
                <Card labelledBy={`${rid}-next-h`} className="gap-3">
                  <CardHeader className="items-baseline">
                    <h2 id={`${rid}-next-h`} className="m-0 text-base font-semibold">Sắp công bố</h2>
                    <button type="button" onClick={() => choose("lich")}
                      className="inline-flex min-h-9 cursor-pointer items-center text-[13px] font-medium text-macro hover:underline">
                      Xem lịch đầy đủ →
                    </button>
                  </CardHeader>
                  {upcoming.length ? (
                    <ul className="m-0 list-none p-0">
                      {upcoming.map((e) => (
                        <CalendarRow key={`${e.item}-${e.date}`} e={e}
                          onPick={e.card && charted.has(e.card) ? () => pick(e.card as string) : undefined} />
                      ))}
                    </ul>
                  ) : (
                    <p className="m-0 py-2 text-sm text-muted">Không có kỳ nào sắp công bố trong {d.calendar.ahead} ngày tới.</p>
                  )}
                </Card>
              )}
            </div>
          </>
        )}
      </div>

      <div {...pane("chi-so")}>
        {empty ? emptyCard : (
          /* Màn rộng: danh sách bên trái, biểu đồ dính bên phải nên bấm chỉ số nào cũng thấy biểu đồ ngay tại chỗ.
             Màn hẹp: một cột, biểu đồ chen ngay dưới dòng đang chọn (cùng cha, cùng key nên không dựng lại).
             Tùy chỉnh sửa ngay trong danh sách (đưa lên, đưa xuống, bỏ, thêm ở cuối); biểu đồ đang xem giữ nguyên. */
          <section aria-labelledby={`${rid}-cards-h`} className="grid grid-cols-1 items-start gap-4 wide:grid-cols-[minmax(320px,380px)_minmax(0,1fr)] wide:items-stretch">
            <div className="flex min-w-0 flex-col gap-2">
              <div className="flex min-h-9 items-center justify-between gap-2">
                <h2 id={`${rid}-cards-h`} className="m-0 text-base font-semibold">Chỉ số chính</h2>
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
              {/* Màn rộng biểu đồ đã nằm cạnh nên bỏ dòng gợi ý chọn chỉ số, để 10 dòng cùng biểu đồ vừa một màn hình */}
              <p className={cx("m-0 text-xs text-muted", !editing && "wide:hidden")}>
                {editing
                  ? "Đưa lên, đưa xuống, bỏ hoặc thêm chỉ số; thay đổi được lưu ngay"
                  : `Chọn một chỉ số để xem biểu đồ ${wide ? "bên phải" : "ngay bên dưới"}`}
              </p>
              {saveError && <p role="alert" className="m-0 text-sm text-neg">{saveError}</p>}
              <div role="group" aria-label="Danh sách chỉ số" aria-busy={busy} className="flex min-w-0 flex-col gap-1.5">
                {d.indicators.flatMap((c, i) => {
                  if (editing)
                    return [
                      <EditRow key={c.key} c={c} index={i} count={d.indicators.length} busy={busy} onMove={(by) => move(i, by)}
                        onRemove={() => void save(cards.filter((k) => k !== c.key))} />,
                    ];
                  const row = (
                    <div key={c.key} id={`${rid}-row-${c.key}`} className="scroll-mt-4 menu-top:scroll-mt-20">
                      <IndicatorRow c={c} selected={c.key === selected?.key} controls={`${rid}-chart`} onSelect={(el) => select(c.key, el)} />
                    </div>
                  );
                  return !wide && c.key === selected?.key && panel ? [row, panel] : [row];
                })}
                {editing && <AddRow options={options} busy={busy} onAdd={(k) => void save([...cards, k])} />}
              </div>
            </div>
            {wide && panel}
          </section>
        )}
      </div>

      <div {...pane("lich")}>
        {d.calendar ? <CalendarBlock cal={d.calendar} cards={charted} onPick={pick} /> : (
          <Card><p className="m-0 text-sm text-muted">Chưa có lịch công bố.</p></Card>
        )}
      </div>

      <p className="m-0 text-xs text-faint">
        Số liệu từ NHNN, Cục Thống kê, IMF và FRED, chỉ gồm số đã công bố; ngày công bố ghi &ldquo;khoảng&rdquo; là ước tính khi
        dựng lịch sử. Trang chỉ mô tả diễn biến, không phải khuyến nghị đầu tư.
      </p>
    </main>
  );
}
