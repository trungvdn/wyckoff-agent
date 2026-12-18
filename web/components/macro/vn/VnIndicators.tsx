"use client";

// Tab Chỉ số của Vĩ mô Việt Nam (#83, bản V3 18/12/2026): trạm biểu đồ.
// - Cột trái: ô tìm, nhóm thu gọn được (nhớ trong localStorage), mọi chỉ số của danh mục; sao (chỉ hiện khi rê chuột
//   hoặc khi đã ghim) để ghim, bỏ ghim lên Tổng quan (lưu theo tài khoản, PUT /api/macro/layout). Thứ tự trên Tổng quan
//   chỉnh ở nhóm "Thứ tự trên Tổng quan", mặc định thu gọn để không lặp danh sách.
// - Khung phải: dải tên, số, kỳ dính đầu khung khi cuộn; mô tả, nguồn, ngày công bố; thanh công cụ chia nhóm Khoảng
//   thời gian (1N…Tất cả, bộ chọn khoảng), Cách xem (tháng / năm), So sánh (chọn chuỗi, So nhanh theo ngữ cảnh, Base 100,
//   đặt theo tháng công bố khi so với VN-Index), Công cụ (đặt lại, toàn màn hình, PNG, CSV); biểu đồ; số đo của khoảng;
//   bảng số liệu.
// - Khoảng dài hơn lịch sử đã lưu (PMI mới có từ 11/2024) bị khóa; đang chọn khoảng đó thì hiện Tất cả và ghi lý do.
// Mọi con số do API tính; CSV chỉ chép số API trả.
import { ArrowDown, ArrowUp, CalendarRange, ChevronDown, Download, Expand, ImageDown, Maximize2, Minimize2, RotateCcw, Search, Star } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiError, getMacroSeries } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import {
  GROUP_LABEL, GROUP_ORDER, QUICK_COMPARE, macroBps, macroChange, macroGroup, macroIsRate, macroPeriod, macroPeriodShort,
  macroValue, type MacroGroup,
} from "@/lib/macro";
import type { MacroIndicator, MacroSeries, MacroTransform } from "@/lib/types";
import { Segmented } from "../Segmented";
import { cardPeriod, dataStatus, Delta, StatusBadge, ValueText } from "./parts";
import { VnChart, type ChartApi } from "./VnChart";
import { SeasonChart } from "./VnSeason";

type Mode = "month" | "year";
export type PresetId = "1y" | "3y" | "5y" | "10y" | "all";

export const PRESETS: { id: PresetId; label: string; name: string; months?: number }[] = [
  { id: "1y", label: "1N", name: "1 năm", months: 12 },
  { id: "3y", label: "3N", name: "3 năm", months: 36 },
  { id: "5y", label: "5N", name: "5 năm", months: 60 },
  { id: "10y", label: "10N", name: "10 năm", months: 120 },
  { id: "all", label: "Tất cả", name: "Tất cả" },
];

const YEAR_AGG = { avg: "bình quân các kỳ trong năm", end: "số cuối năm", sum: "tổng các kỳ trong năm" } as const;
/** Nhãn phép biến đổi (server kiểm lại chỉ số nào nhận phép nào: wyckoff/macro_view.py `transforms`). */
const TRANSFORM_LABEL: Record<MacroTransform, string> = {
  prev: "So kỳ trước", yoy: "So cùng kỳ năm trước", ytd: "Từ đầu năm", ma3: "Trung bình trượt 3 kỳ", ma12: "Trung bình trượt 12 tháng",
  season: "Mùa vụ (so các năm)",
};
const TRANSFORM_HINT: Record<MacroTransform, string> = {
  prev: "Thay đổi so với kỳ liền trước (MoM với chuỗi tháng, QoQ với chuỗi quý)",
  yoy: "Thay đổi so với cùng kỳ năm trước (YoY)",
  ytd: "Kim ngạch, cán cân: lũy kế từ tháng 1; CPI: bình quân từ đầu năm, cách Cục Thống kê công bố",
  ma3: "Bình quân 3 kỳ liền nhau gần nhất, làm mịn biến động ngắn",
  ma12: "Bình quân 12 tháng liền nhau, bỏ yếu tố mùa vụ",
  season: "Năm nay, năm trước, bình quân 3 năm, 5 năm theo từng tháng",
};
const VNINDEX = { key: "vnindex", name: "VN-Index" };
type Focus = { key: string; period: string; n: number };

function monthsBack(last: string, months: number): string {
  const d = new Date(Date.UTC(Number(last.slice(0, 4)), Number(last.slice(5, 7)) - 1, 1));
  d.setUTCMonth(d.getUTCMonth() - (months - 1));
  return d.toISOString().slice(0, 7);
}

const lastMonth = (c: MacroIndicator, asOf: string) => (c.latest ? (c.step ? asOf : c.latest.period).slice(0, 7) : null);

/** Số tháng lịch sử đã lưu của chỉ số (chuỗi quý tính 3 tháng mỗi kỳ). */
const historyMonths = (c: MacroIndicator) => (c.history ? c.history.n * (c.freq === "Q" ? 3 : 1) : 0);

/** Khoảng `id` nằm trong lịch sử đã lưu: thiếu tối đa một kỳ vẫn tính là đủ (kỳ đầu, kỳ cuối rơi giữa tháng). */
export function presetFits(c: MacroIndicator, id: PresetId): boolean {
  const months = PRESETS.find((p) => p.id === id)?.months;
  if (!months || !c.history) return true;
  return historyMonths(c) >= months - (c.freq === "Q" ? 3 : 1);
}

function presetRange(id: PresetId, m: Mode, last: string | null): { start?: string; end?: string } {
  const months = PRESETS.find((p) => p.id === id)?.months;
  if (!months || !last) return {};
  const start = m === "year" ? `${Number(last.slice(0, 4)) - months / 12 + 1}-01` : monthsBack(last, months);
  return { start, end: last };
}

const fieldCls = "h-9 cursor-pointer rounded-md border border-line bg-sunken px-2 text-[13px] text-fg tabular-nums sm:h-8";
const iconBtn =
  "grid size-9 shrink-0 cursor-pointer place-items-center rounded-md border border-line text-fg-2 transition-colors duration-150 " +
  "hover:enabled:border-line-strong hover:enabled:text-fg focus-visible:outline-2 focus-visible:outline-macro disabled:cursor-not-allowed disabled:opacity-40 sm:size-8";

/** Chú thích nổi khi rê chuột hoặc focus (thay `title` chậm hiện): nút công cụ, ô bị khóa. */
function Tip({ text, children, side = "top", end }: { text: string; children: ReactNode; side?: "top" | "bottom"; end?: boolean }) {
  return (
    <span className="group/tip relative inline-flex">
      {children}
      <span role="tooltip"
        className={cx("pointer-events-none absolute z-30 hidden w-max max-w-60 rounded-md border border-line-strong bg-raised px-2 py-1 text-[11px] leading-snug text-fg shadow-md group-hover/tip:block group-focus-within/tip:block",
          end ? "right-0" : "left-1/2 -translate-x-1/2", side === "top" ? "bottom-full mb-1.5" : "top-full mt-1.5")}>
        {text}
      </span>
    </span>
  );
}

/** Nhóm của thanh công cụ: nhãn nhỏ bên trái cùng hàng (ẩn dưới 1500px để thanh công cụ gọn hai hàng, vẫn đọc được bằng trình đọc màn hình). */
function ToolGroup({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cx("flex min-w-0 flex-wrap items-center gap-1.5", className)}>
      <span aria-hidden="true" className="mr-0.5 text-[11px] font-medium text-muted max-[1500px]:hidden">{label}</span>
      {children}
    </div>
  );
}

/** Ô tháng: chọn tháng và năm bằng chữ tiếng Việt (input month hiện theo ngôn ngữ trình duyệt). */
function MonthSelect({ label, value, min, max, onChange }: { label: string; value: string; min?: string; max?: string; onChange: (v: string) => void }) {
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
      <select aria-label={`${label}: tháng`} className={fieldCls} value={month} onChange={(e) => emit(year || String(y1), e.target.value)}>
        {month === "" && <option value="" disabled>—</option>}
        {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0")).map((m) => <option key={m} value={m}>T{Number(m)}</option>)}
      </select>
      <select aria-label={`${label}: năm`} className={fieldCls} value={year} onChange={(e) => emit(e.target.value, month || "01")}>
        {year === "" && <option value="" disabled>—</option>}
        {years.map((y) => <option key={y} value={y}>{y}</option>)}
      </select>
    </span>
  );
}

/** Bộ chọn khoảng: một nút ghi khoảng đang xem, mở hộp chọn Từ – Đến, Áp dụng mới tải lại biểu đồ. */
function RangePicker({ start, end, min, max, onApply }: {
  start: string; end: string; min?: string; max?: string; onApply: (start: string, end: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({ start, end });
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const label = start && end ? `${macroPeriod(`${start}-01`, "M")} – ${macroPeriod(`${end}-01`, "M")}` : "Chọn khoảng";
  const bad = !!draft.start && !!draft.end && draft.start > draft.end;
  return (
    <div ref={box} className="relative">
      <button type="button" aria-expanded={open} aria-controls={id} aria-label={`Khoảng thời gian: ${label}. Bấm để chọn`}
        onClick={() => { setDraft({ start, end }); setOpen((v) => !v); }}
        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-line bg-sunken px-2.5 text-[13px] text-fg tabular-nums transition-colors duration-150 hover:border-line-strong focus-visible:outline-2 focus-visible:outline-macro sm:h-8">
        <CalendarRange aria-hidden="true" className="size-4 text-muted" />{label}
      </button>
      {open && (
        <div id={id} role="dialog" aria-label="Chọn khoảng thời gian"
          className="absolute top-full left-0 z-30 mt-1.5 flex w-max flex-col gap-3 rounded-lg border border-line-strong bg-raised p-3 shadow-lg">
          <div className="flex flex-col gap-2 text-xs text-muted">
            <span className="flex items-center justify-between gap-3">Từ kỳ <MonthSelect label="Từ kỳ" value={draft.start} min={min} max={max} onChange={(v) => setDraft((d) => ({ ...d, start: v }))} /></span>
            <span className="flex items-center justify-between gap-3">Đến kỳ <MonthSelect label="Đến kỳ" value={draft.end} min={min} max={max} onChange={(v) => setDraft((d) => ({ ...d, end: v }))} /></span>
          </div>
          {min && <p className="m-0 text-[11px] text-muted">Có số từ {macroPeriod(`${min}-01`, "M")} tới {macroPeriod(`${max}-01`, "M")}.</p>}
          {bad && <p role="alert" className="m-0 text-[11px] text-neg">Kỳ bắt đầu phải trước kỳ kết thúc.</p>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" className="h-8 px-3 text-[13px]" onClick={() => setOpen(false)}>Hủy</Button>
            <Button className="h-8 px-3 text-[13px]" disabled={bad || !draft.start || !draft.end}
              onClick={() => { onApply(draft.start, draft.end); setOpen(false); }}>Áp dụng</Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, sub, hint, wrap }: { label: string; value: string; sub?: string; hint?: string; wrap?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-md border border-line bg-sunken/60 px-3 py-2" title={hint}>
      <span className="text-xs text-muted">{label}</span>
      <span className="truncate font-mono text-base leading-tight font-semibold text-fg tabular-nums">{value}</span>
      <span className={cx("min-h-4 font-mono text-[11px] text-muted tabular-nums", wrap ? "leading-snug" : "truncate")}>{sub}</span>
    </div>
  );
}

/** Chỉ số mới có một kỳ số liệu: hiện số, ngày, nguồn, trạng thái; không vẽ đường (một điểm không có xu hướng). */
function SinglePoint({ c }: { c: MacroIndicator }) {
  const status = dataStatus(c);
  return (
    <div className="flex min-h-[220px] flex-1 flex-col items-start justify-center gap-3 rounded-md border border-dashed border-line px-5 py-6">
      <span className="text-xs text-muted">{c.step ? `Hiệu lực từ ${fmtDate(c.latest!.period)}` : cardPeriod(c)}</span>
      <ValueText v={c.latest!.value} unit={c.unit} className="text-3xl leading-none" />
      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs tabular-nums">
        <dt className="text-muted">Nguồn</dt><dd className="m-0 text-fg-2">{c.source}</dd>
        <dt className="text-muted">Công bố</dt><dd className="m-0 text-fg-2">{c.latest!.published_est ? "khoảng " : ""}{fmtDate(c.latest!.published)}</dd>
        <dt className="text-muted">Tình trạng</dt><dd className="m-0 text-fg-2">{status?.title ?? "Đúng lịch"}</dd>
      </dl>
      <p className="m-0 max-w-[60ch] text-[13px] text-fg-2">
        Hệ thống mới lưu một kỳ số liệu của {c.name}, nên chưa vẽ biểu đồ hay tính thay đổi, bình quân. Biểu đồ hiện khi có từ hai kỳ trở lên.
      </p>
    </div>
  );
}

/** CSV cho Excel tiếng Việt (BOM, dấu `;`, số kiểu 1.725,36), chỉ chép số của khoảng đang xem. */
function downloadCsv(s: MacroSeries) {
  const freq = s.freq === "Q" ? "Q" : "M";
  const num = (v: number | null | undefined) => (v == null ? "" : String(Math.round(v * 10000) / 10000).replace(".", ","));
  const head = [s.align === "published" ? "Tháng công bố" : "Kỳ", ...(s.align === "published" ? ["Kỳ dữ liệu"] : []), `${s.name} (${s.unit})`,
    `So kỳ trước (${s.change_kind === "pct" ? "%" : s.unit === "%" ? "điểm %" : s.unit})`,
    ...(s.overlay ? [`${s.overlay.name} (${s.overlay.unit})`] : []), "Ngày công bố", "Loại ngày"];
  const ov = new Map((s.overlay?.points ?? []).map((p) => [p.period.slice(0, 7), p.value]));
  const rows = s.points.map((p) => [macroPeriod(p.period, s.align === "published" ? "M" : freq), ...(s.align === "published" ? [p.data_period ? macroPeriod(p.data_period, freq) : ""] : []),
    num(p.value), num(p.change), ...(s.overlay ? [num(ov.get(p.period.slice(0, 7)))] : []),
    p.published ? fmtDate(p.published) : "", p.published ? (p.published_est ? "ước tính" : "nguồn hoặc ngày hệ thống có số") : ""]);
  const csv = "\uFEFF" + [head, ...rows].map((r) => r.join(";")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = `${s.key}_${s.start ?? ""}_${s.end ?? ""}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** Khung biểu đồ của chỉ số đang chọn; khoảng thời gian, cách xem giữ nguyên khi đổi chỉ số. */
function SeriesPanel({ c, all, asOf, preset, setPreset, rid, focus }: {
  c: MacroIndicator; all: MacroIndicator[]; asOf: string; preset: PresetId | null; setPreset: (p: PresetId | null) => void; rid: string;
  focus?: Focus | null;
}) {
  const last = lastMonth(c, asOf);
  const [mode, setMode] = useState<Mode>("month");
  const [custom, setCustom] = useState<{ start?: string; end?: string }>({});
  // bấm ô Heatmap: khoảng 24 tháng kết thúc ở kỳ của ô (đổi state theo prop ngay khi render, không qua effect)
  const [seenFocus, setSeenFocus] = useState(focus);
  if (focus !== seenFocus) {
    setSeenFocus(focus);
    if (focus && focus.key === c.key) {
      setCustom({ start: monthsBack(focus.period, 24), end: focus.period });
      setMode("month");
    }
  }
  // so sánh nhớ theo chỉ số chính: đổi chỉ số thì về "Không" (cặp cũ thường không còn ý nghĩa), quay lại thì còn
  const [compareBy, setCompareBy] = useState<Record<string, string>>({});
  const [base100, setBase100] = useState(false);
  const [byPublish, setByPublish] = useState(true);
  const [retry, setRetry] = useState(0);
  const [showTable, setShowTable] = useState(false);
  // bảng mở rộng: hết chiều ngang dưới biểu đồ; vị trí cuộn của bảng giữ khi đóng, mở, đổi chỗ
  const [tableWide, setTableWide] = useState(false);
  const tableScroll = useRef(0);
  // phép biến đổi nhớ theo chỉ số (đổi chỉ số thì về số gốc, quay lại thì còn)
  const [transformBy, setTransformBy] = useState<Record<string, MacroTransform | "">>({});
  const byKey = useMemo(() => new Map(all.map((x) => [x.key, x])), [all]);
  const usable = (k: string) => k === VNINDEX.key || (k !== c.key && !!byKey.get(k)?.latest && (byKey.get(k)?.spark.length ?? 0) > 1);
  const compare = compareBy[c.key] ?? "";
  const tf = mode === "month" ? transformBy[c.key] ?? "" : "";
  const cmp = compare && usable(compare) && mode === "month" && !tf ? compare : "";
  const cmpCard = cmp && cmp !== VNINDEX.key ? byKey.get(cmp) : undefined;
  const canRebase = !!cmp && !!c.rebase && (cmp === VNINDEX.key || !!cmpCard?.rebase);
  const rebaseWhy = !cmp ? "Chọn chuỗi so sánh để dùng Base 100"
    : canRebase ? "Đưa hai chuỗi về 100 tại tháng đầu cùng có số để so mức thay đổi"
      : `Base 100 chỉ dùng cho chuỗi mức (tỷ giá, kim ngạch, VN-Index); ${!c.rebase ? c.name : cmpCard?.name ?? "chuỗi này"} là tỷ lệ hoặc chỉ số quanh ngưỡng`;
  const canAlign = cmp === VNINDEX.key && c.freq !== "D" && !c.step;
  const align = canAlign && byPublish ? "published" : "period";
  const fits = !preset || presetFits(c, preset);
  const eff: PresetId | null = preset && !fits ? "all" : preset;
  // theo tháng công bố: khoảng có sẵn kết thúc ở tháng công bố của số mới nhất (CPI T11 công bố 06/12 nằm ở tháng 12),
  // không cắt mất số mới nhất; khoảng người dùng tự chọn giữ nguyên
  const lastPub = align === "published" && c.latest?.published ? c.latest.published.slice(0, 7) : last;
  const range = eff ? presetRange(eff, mode, lastPub) : custom;
  const want = `${c.key}|${mode}|${range.start ?? ""}|${range.end ?? ""}|${cmp}|${canRebase && base100 ? 1 : 0}|${align}|${tf}`;
  // Kết quả theo đúng khóa yêu cầu (`want`): phản hồi về sai thứ tự chỉ ghi vào ô của khóa của nó, không bao giờ hiện
  // cho khóa khác. `loaded` là lần tải gần nhất, chỉ được giữ hiển thị (làm mờ) khi cùng chỉ số, cùng chuỗi so sánh,
  // cùng phép biến đổi và cách xem (chỉ khác khoảng thời gian); khác thì hiện khung chờ, không vẽ số cũ dưới tên mới.
  const [cache, setCache] = useState<Map<string, MacroSeries>>(() => new Map());
  const [loaded, setLoaded] = useState<{ want: string; data: MacroSeries } | null>(null);
  const [error, setError] = useState<{ want: string; text: string } | null>(null);
  const api = useRef<ChartApi | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const hit = cache.get(want);

  useEffect(() => {
    if (hit) return;
    const ctl = new AbortController();
    const [key, m, start, end, ov, b, al, t] = want.split("|");
    getMacroSeries(key, {
      mode: m as Mode, start: start || undefined, end: end || undefined, overlay: ov || undefined, base100: b === "1",
      align: al as "period" | "published", transform: t || undefined,
    }, ctl.signal)
      .then((data) => {
        if (ctl.signal.aborted) return;   // phản hồi của yêu cầu đã bị thay: bỏ
        setCache((m0) => new Map(m0).set(want, data));
        setLoaded({ want, data });
        setError(null);
      })
      .catch((err: unknown) => {
        if (ctl.signal.aborted) return;
        setError({ want, text: err instanceof ApiError ? err.message : "Không tải được chuỗi số liệu" });
      });
    return () => ctl.abort();
  }, [want, retry, hit]);

  const keep = loaded && loaded.data.key === c.key && (loaded.data.overlay?.key ?? "") === cmp
    && (loaded.data.transform?.key ?? "") === tf && loaded.data.mode === mode ? loaded.data : null;
  const s = hit ?? keep;
  const stale = !hit;
  const failed = error?.want === want ? error.text : null;
  const freq = s?.freq === "Q" ? "Q" : "M";
  const st = s?.stats;
  const period = (p: string) => macroPeriod(p, freq);
  const status = dataStatus(c);
  const word = mode === "year" ? "năm" : freq === "Q" ? "quý" : "tháng";
  const quick = (QUICK_COMPARE[c.key] ?? []).filter(usable).slice(0, 4);
  const nameOf = (k: string) => (k === VNINDEX.key ? VNINDEX.name : byKey.get(k)?.name ?? k);
  const setCompare = (k: string) => setCompareBy((m) => ({ ...m, [c.key]: k }));
  const pos = st && st.max.value > st.min.value ? (st.last.value - st.min.value) / (st.max.value - st.min.value) : null;
  // phép hợp lệ: theo response gần nhất của đúng chỉ số này (server kiểm lại khi gọi)
  // chuỗi ngắn: không có trung bình trượt, so cùng kỳ, mùa vụ khi chưa đủ số (13 kỳ cho phép theo năm, 4 kỳ cho MA3)
  const hn = c.history?.n ?? 0;
  const valid = ((loaded?.data.key === c.key ? loaded.data.transforms : undefined) ?? [])
    .filter((t) => (t === "ma3" ? hn >= 4 : t === "ma12" || t === "yoy" || t === "season" || t === "ytd" ? hn >= 13 : hn >= 2));
  const single = hn <= 1;
  const setTf = (t: MacroTransform | "") => setTransformBy((m) => ({ ...m, [c.key]: t }));
  const gapNote = s && mode === "month" ? [
    ...(s.gaps ?? []).map((g) => ({ g, who: s.name })),
    ...(s.overlay?.gaps ?? []).map((g) => ({ g, who: s.overlay!.name })),
  ] : [];
  const season = tf === "season" && s?.season;

  return (
    <section ref={frame} aria-labelledby={`${rid}-chart-h`}
      className="flex min-w-0 flex-col gap-3 rounded-lg border border-line bg-surface p-4 [&:fullscreen]:overflow-auto [&:fullscreen]:bg-bg [&:fullscreen]:p-6 wide:h-full">
      {/* Dải dính đầu khung khi cuộn: tên, số mới nhất, kỳ, trạng thái */}
      <div className="sticky top-12 z-20 -mx-4 -mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-t-lg border-b border-line bg-surface/95 px-4 py-2.5 backdrop-blur-md menu-top:top-38">
        <h2 id={`${rid}-chart-h`} className="m-0 flex min-w-0 items-center gap-2 text-base font-semibold text-fg">
          <span className="truncate">{c.name}</span><StatusBadge s={status} />
        </h2>
        {c.latest && (
          <span className="flex items-baseline gap-2 text-xs text-muted tabular-nums">
            <span>Mới nhất · {c.step ? `từ ${fmtDate(c.latest.period)}` : macroPeriodShort(c.latest.period, c.freq)}</span>
            <ValueText v={c.latest.value} unit={c.unit} className="text-xl leading-6" />
          </span>
        )}
      </div>

      {/* Mô tả, nguồn, ngày công bố; thay đổi so với kỳ trước, cùng kỳ */}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="flex min-w-0 flex-1 basis-72 flex-col gap-1">
          <p className="m-0 max-w-[76ch] text-[13px] leading-relaxed text-fg-2">{c.desc}</p>
          {c.latest && (
            <p className="m-0 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted tabular-nums">
              <span>Nguồn: {c.source}</span>
              <span>Kỳ dữ liệu: {c.step ? `hiệu lực từ ${fmtDate(c.latest.period)}` : macroPeriodShort(c.latest.period, c.freq)}</span>
              <span>Công bố: {c.latest.published_est ? "khoảng " : ""}{fmtDate(c.latest.published)}</span>
              <span>Tần suất: {c.freq === "D" ? "ngày (biểu đồ gộp theo tháng)" : c.freq === "Q" ? "quý" : "tháng"}</span>
              {c.freshness?.expected && c.freshness.state !== "effective" && (
                <span>Kỳ sau ({macroPeriodShort(c.freshness.next_period!, c.freq)}) thường công bố khoảng {fmtDate(c.freshness.expected)}</span>
              )}
            </p>
          )}
        </div>
        {c.latest && (
          <span className="flex min-w-0 flex-col gap-0.5 text-xs text-muted tabular-nums sm:items-end sm:text-right">
            {c.step ? (
              <span>Lần đổi gần nhất <Delta c={c.change} kind={c.change_kind} unit={c.unit} />{macroIsRate(c.key) && c.change != null && <span> ({macroBps(c.change)})</span>}</span>
            ) : (
              <>
                {c.prev_missing && !c.prev
                  ? <span>{macroPeriodShort(c.prev_missing, c.freq)} chưa có số, chưa so được kỳ trước</span>
                  : <Delta c={c.change} kind={c.change_kind} unit={c.unit} suffix={c.prev ? `so với ${macroPeriodShort(c.prev.period, c.freq)}` : undefined} />}
                {c.yoy && <Delta c={c.yoy.change} kind={c.change_kind} unit={c.unit} suffix={`so với ${macroPeriodShort(c.yoy.period, c.freq)}`} />}
              </>
            )}
          </span>
        )}
      </div>

      {/* Thanh công cụ hai hàng: khoảng, cách xem, công cụ; rồi so sánh */}
      <div className="flex flex-col gap-2 border-y border-line py-2.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <ToolGroup label="Khoảng thời gian">
          <div role="radiogroup" aria-label="Khoảng có sẵn" className="flex items-center rounded-md border border-line bg-sunken p-0.5">
            {PRESETS.map((o) => {
              const ok = presetFits(c, o.id);
              const on = eff === o.id;
              const btn = (
                <button key={o.id} type="button" role="radio" aria-checked={on} aria-label={o.name} disabled={!ok}
                  onClick={() => setPreset(o.id)}
                  className={cx("h-8 min-w-10 cursor-pointer rounded px-2 text-[13px] font-medium tabular-nums transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-macro disabled:cursor-not-allowed sm:h-7",
                    on ? "bg-raised text-fg shadow-sm" : "text-muted hover:enabled:text-fg disabled:text-faint/60")}>
                  {o.label}
                </button>
              );
              return ok ? btn : (
                <Tip key={o.id} text={`${c.name} mới có ${historyMonths(c)} tháng số liệu (từ ${c.history ? macroPeriod(`${c.history.first}-01`, "M") : "—"}), chưa đủ ${o.name}`}>{btn}</Tip>
              );
            })}
          </div>
          <RangePicker start={s?.start ?? range.start ?? ""} end={s?.end ?? range.end ?? ""} min={s?.available.first ?? undefined}
            max={s?.available.last ?? undefined}
            onApply={(start, end) => { setCustom({ start, end }); setPreset(null); }} />
        </ToolGroup>
        <ToolGroup label="Cách xem">
          <Segmented id={`${rid}-mode`} label="Cách xem" size="sm" value={mode} onChange={setMode}
            items={[{ key: "month", label: c.freq === "Q" ? "Quý" : "Tháng" }, { key: "year", label: "Năm" }]} />
          {valid.length > 0 && (
            <Tip text={tf ? TRANSFORM_HINT[tf] : mode === "year" ? "Phép biến đổi chỉ có khi xem theo tháng, quý" : "Số gốc như nguồn công bố"}>
              <select aria-label="Phép biến đổi" className={cx(fieldCls, "max-w-44")} value={tf} disabled={mode === "year"}
                onChange={(e) => setTf(e.target.value as MacroTransform | "")}>
                <option value="">Số gốc</option>
                {valid.map((t) => <option key={t} value={t}>{TRANSFORM_LABEL[t]}</option>)}
              </select>
            </Tip>
          )}
        </ToolGroup>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <ToolGroup label="So sánh" className="min-w-0">
          <select aria-label="So sánh với" className={cx(fieldCls, "max-w-52")} value={cmp} disabled={mode === "year" || !!tf}
            title={mode === "year" ? "So sánh chỉ có khi xem theo tháng, quý" : tf ? "Bỏ phép biến đổi để so sánh hai chuỗi số gốc" : undefined}
            onChange={(e) => setCompare(e.target.value)}>
            <option value="">Không so sánh</option>
            <option value={VNINDEX.key}>{VNINDEX.name}</option>
            {all.filter((o) => usable(o.key) && o.key !== VNINDEX.key).map((o) => <option key={o.key} value={o.key}>{o.name}</option>)}
          </select>
          <Tip text={rebaseWhy}>
            <label className={cx("flex h-9 items-center gap-1.5 rounded-md px-1 text-[13px] sm:h-8", canRebase ? "cursor-pointer text-fg-2" : "cursor-not-allowed text-faint")}>
              <input type="checkbox" className="size-4 accent-[var(--color-macro)]" disabled={!canRebase} checked={base100 && canRebase}
                onChange={(e) => setBase100(e.target.checked)} />
              Base 100
            </label>
          </Tip>
          {canAlign && (
            <Tip text="Đặt mỗi số vào tháng nó được công bố (số tháng 10 công bố đầu tháng 11 nằm ở tháng 11), để so với VN-Index không dùng số trước khi thị trường biết">
              <label className="flex h-9 cursor-pointer items-center gap-1.5 rounded-md px-1 text-[13px] text-fg-2 sm:h-8">
                <input type="checkbox" className="size-4 accent-[var(--color-macro)]" checked={byPublish} onChange={(e) => setByPublish(e.target.checked)} />
                Theo tháng công bố
              </label>
            </Tip>
          )}
        </ToolGroup>
      {quick.length > 0 && mode === "month" && !tf && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
          <span>So nhanh:</span>
          {quick.map((k) => (
            <button key={k} type="button" aria-pressed={cmp === k} onClick={() => setCompare(cmp === k ? "" : k)}
              className={cx("h-7 cursor-pointer rounded-full border px-2.5 text-xs transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-macro",
                cmp === k ? "border-macro-cmp/60 bg-macro-cmp/10 text-fg" : "border-line text-fg-2 hover:border-line-strong hover:text-fg")}>
              {nameOf(k)}
            </button>
          ))}
        </div>
      )}
        <ToolGroup label="Công cụ" className="ml-auto">
          <Tip end text="Đặt lại khung về toàn bộ khoảng"><button type="button" className={iconBtn} aria-label="Đặt lại khung biểu đồ" disabled={!s?.points.length} onClick={() => api.current?.reset()}>
            <RotateCcw className="size-4" aria-hidden="true" />
          </button></Tip>
          <Tip end text="Xem toàn màn hình (Esc để thoát)"><button type="button" className={iconBtn} aria-label="Xem toàn màn hình"
            onClick={() => (document.fullscreenElement ? document.exitFullscreen() : frame.current?.requestFullscreen())}>
            <Expand className="size-4" aria-hidden="true" />
          </button></Tip>
          <Tip end text="Tải ảnh PNG của biểu đồ"><button type="button" className={iconBtn} aria-label="Tải ảnh PNG của biểu đồ" disabled={!s?.points.length}
            onClick={() => api.current?.png(`${c.key}_${s?.start ?? ""}_${s?.end ?? ""}`)}>
            <ImageDown className="size-4" aria-hidden="true" />
          </button></Tip>
          <Tip end text="Tải số liệu khoảng đang xem (CSV cho Excel)"><button type="button" className={iconBtn} aria-label="Tải số liệu CSV" disabled={!s?.points.length} onClick={() => s && downloadCsv(s)}>
            <Download className="size-4" aria-hidden="true" />
          </button></Tip>
        </ToolGroup>
      </div>
      </div>

      {s && !single && s.points.length >= 2 && s.points.length <= 3 && (
        <p role="status" className="m-0 rounded-md border border-notice-warn/30 bg-notice-warn/10 px-3 py-1.5 text-xs text-fg-2">
          Mới có {s.points.length} kỳ số liệu trong khoảng này: chưa đủ để đánh giá xu hướng, không vẽ đường bình quân.
        </p>
      )}
      {gapNote.length > 0 && (
        <p className="m-0 text-xs text-muted tabular-nums">
          Thiếu số, đường ngắt ở: {gapNote.map(({ g, who }) => `${who} ${macroPeriod(`${g.from}-01`, "M")}${g.to !== g.from ? `–${macroPeriod(`${g.to}-01`, "M")}` : ""}`).join("; ")}.
        </p>
      )}
      {s?.transform && (
        <p className="m-0 text-xs text-muted">{s.transform.label}: {TRANSFORM_HINT[s.transform.key]}. Kỳ thiếu số tham chiếu thì bỏ, không nội suy.</p>
      )}
      {s?.align === "published" && c.latest && s.points.length > 0 && (
        <p className="m-0 flex flex-wrap gap-x-4 gap-y-0.5 rounded-md bg-sunken/60 px-3 py-1.5 text-xs text-muted tabular-nums">
          <span>Chế độ: <span className="text-fg-2">theo thời điểm công bố</span></span>
          <span>Mới nhất: <span className="font-mono text-fg-2">{macroValue(c.latest.value, c.unit)}</span> · kỳ {macroPeriodShort(c.latest.period, c.freq)} · công bố {c.latest.published_est ? "khoảng " : ""}{fmtDate(c.latest.published)}</span>
          <span>Cuối khoảng phân tích: <span className="font-mono text-fg-2">{macroValue(s.points.at(-1)!.value, s.unit)}</span> · kỳ {s.points.at(-1)!.data_period ? macroPeriodShort(s.points.at(-1)!.data_period!, c.freq) : "—"} · tháng công bố {macroPeriod(s.points.at(-1)!.period, "M")}</span>
        </p>
      )}

      {single ? (
        <SinglePoint c={c} />
      ) : failed ? (
        <div role="alert" className="flex min-h-[300px] flex-1 flex-col items-center justify-center gap-3 rounded-md border border-dashed border-neg/40 text-center">
          <p className="m-0 text-sm text-fg-2">{failed}</p>
          <Button variant="ghost" className="h-9 px-3 text-[13px]" onClick={() => setRetry((n) => n + 1)}>Thử tải lại</Button>
        </div>
      ) : s ? (
        <div aria-busy={stale} className={cx("flex min-h-0 flex-1 flex-col gap-3 transition-opacity duration-200", stale && "pointer-events-none opacity-50")}>
          {season ? <SeasonChart lines={s.season!.lines} unit={s.unit} name={c.name} /> : (
            // bảng cạnh biểu đồ chỉ khi khung đủ rộng (theo cỡ thật của khung, container query), không thì xuống dưới
            <div className="@container min-w-0">
              <div className={cx("grid min-h-0 gap-3", showTable && !tableWide && "@[1080px]:grid-cols-[minmax(0,1fr)_minmax(420px,38%)]")}>
                <VnChart data={s} base100={canRebase && base100} apiRef={api} className="h-[clamp(300px,calc(100dvh-470px),540px)] min-w-0" />
                {showTable && table(tableWide ? "max-h-[28rem]" : "max-h-80 @[1080px]:max-h-[clamp(300px,calc(100dvh-470px),540px)]", `${rid}-table`)}
              </div>
            </div>
          )}
          {st && !season && (
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
                <Stat label="Cuối khoảng" value={macroValue(st.last.value, s.unit)} wrap
                  sub={st.last.data_period ? `kỳ ${period(st.last.data_period)} · công bố ${macroPeriod(st.last.period, "M")}` : period(st.last.period)}
                  hint="Số của kỳ cuối trong khoảng đang xem (có thể khác số mới nhất khi khoảng kết thúc sớm hơn, hoặc khi đặt theo tháng công bố)" />
                <Stat label="Cao nhất" value={macroValue(st.max.value, s.unit)} sub={period(st.max.period)} />
                <Stat label="Thấp nhất" value={macroValue(st.min.value, s.unit)} sub={period(st.min.period)} />
                <Stat label="Bình quân" value={st.avg != null ? macroValue(st.avg, s.unit) : "—"} sub={`${st.n ?? s.points.length} ${word}`}
                  hint={mode === "year" ? "Bình quân các năm đủ kỳ trong khoảng" : `Bình quân cộng ${st.n ?? s.points.length} ${word} trong khoảng`} />
                <Stat label="Thay đổi trong khoảng" value={macroChange(st.change, s.change_kind, s.unit)} sub={`${period(st.first.period)} → ${period(st.last.period)}`}
                  hint={`${s.change_kind === "pct" ? "Phần trăm thay đổi từ kỳ đầu tới kỳ cuối khoảng" : "Chênh lệch từ kỳ đầu tới kỳ cuối khoảng"}; tính trên số gốc 4 chữ số thập phân nên có thể lệch 0,01 so với hiệu hai số đã làm tròn`} />
              </div>
              {pos != null && (
                <div className="flex items-center gap-3 text-xs text-muted tabular-nums">
                  <span className="shrink-0">Vị trí cuối khoảng</span>
                  <span className="relative h-1 flex-1 rounded-full bg-sunken">
                    <span aria-hidden="true" className="absolute top-1/2 size-2 -translate-1/2 rounded-full bg-macro ring-2 ring-surface" style={{ left: `${pos * 100}%` }} />
                  </span>
                  <span className="shrink-0">{Math.round(pos * 100)}% từ thấp nhất tới cao nhất</span>
                </div>
              )}
            </div>
          )}
          {mode === "year" && (
            <p className="m-0 text-xs text-muted">
              Mỗi năm là {YEAR_AGG[s.year_agg]}, chỉ tính các kỳ trong khoảng đã chọn.
              {st?.partial_excluded && " Cao nhất, thấp nhất, bình quân và thay đổi chỉ tính năm đủ kỳ."}
            </p>
          )}
          {!season && <div className="flex flex-wrap items-center gap-2">
            <button type="button" aria-expanded={showTable} aria-controls={`${rid}-table`} onClick={() => setShowTable((v) => !v)}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md px-1 text-[13px] font-medium text-fg-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-macro sm:h-8">
              <ChevronDown aria-hidden="true" className={cx("size-4 transition-transform duration-200", showTable && "rotate-180")} />
              {showTable ? "Ẩn bảng số liệu" : "Bảng số liệu"} ({s.points.length} {mode === "year" ? "năm" : "kỳ"})
            </button>
            {showTable && (
              <button type="button" aria-pressed={tableWide} onClick={() => setTableWide((v) => !v)}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs text-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-macro sm:h-8">
                {tableWide ? <Minimize2 aria-hidden="true" className="size-3.5" /> : <Maximize2 aria-hidden="true" className="size-3.5" />}
                {tableWide ? "Thu gọn bảng" : "Mở rộng bảng"}
              </button>
            )}
          </div>}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          <Skeleton className="h-[clamp(300px,calc(100dvh-470px),540px)]" />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
            {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-[66px]" />)}
          </div>
        </div>
      )}
    </section>
  );

  function table(cls: string, id: string) {
    if (!s) return null;
    const pub = s.align === "published";
    const th = "px-3 py-1.5 font-medium whitespace-nowrap";
    const td = "px-3 py-1.5 whitespace-nowrap";
    return (
      <div id={id} role="region" aria-label={`Bảng số liệu ${s.name}`} tabIndex={0}
        ref={(el) => { if (el && el.dataset.restored !== "1") { el.scrollTop = tableScroll.current; el.dataset.restored = "1"; } }}
        onScroll={(e) => { tableScroll.current = e.currentTarget.scrollTop; }}
        className={cx("min-w-0 overflow-auto rounded-md border border-line focus-visible:outline-2 focus-visible:outline-macro [scrollbar-color:var(--color-line-strong)_transparent] [scrollbar-width:thin]", cls)}>
        <table className="w-full border-collapse text-right text-[13px] tabular-nums">
          <caption className="sr-only">{s.name}: giá trị, so kỳ trước (đúng kỳ liền trước, thiếu thì để trống){pub ? ", đặt theo tháng công bố" : ""}</caption>
          <thead className="sticky top-0 z-10 bg-sunken text-xs text-muted">
            <tr>
              <th scope="col" className={cx(th, "text-left")}>{pub ? "Tháng công bố" : "Kỳ"}</th>
              {pub && <th scope="col" className={cx(th, "text-left")}>Kỳ dữ liệu</th>}
              <th scope="col" className={th}>Giá trị</th>
              <th scope="col" className={th} title="So với đúng kỳ liền trước; kỳ đó thiếu số thì để trống, không so với kỳ cũ hơn">So kỳ trước</th>
              {s.overlay && <th scope="col" className={th}>{s.overlay.name}</th>}
              <th scope="col" className={cx(th, "max-sm:hidden")}>Ngày công bố</th>
            </tr>
          </thead>
          <tbody className="font-mono">
            {[...s.points].reverse().map((p) => {
              const ov = s.overlay?.points.find((x) => x.period.slice(0, 7) === p.period.slice(0, 7));
              return (
                <tr key={p.period} className="border-t border-line hover:bg-raised/40">
                  <td className={cx(td, "text-left font-sans text-fg-2")}>
                    {pub ? macroPeriod(p.period, "M") : period(p.period)}
                    {p.partial && <span className="ml-1 text-[11px] text-muted">(chưa đủ năm)</span>}
                  </td>
                  {pub && <td className={cx(td, "text-left font-sans text-muted")}>{p.data_period ? period(p.data_period) : "—"}</td>}
                  <td className={cx(td, "text-fg")}>{macroValue(p.value, s.unit)}</td>
                  <td className={cx(td, "text-fg-2")}>{p.change == null ? "—" : macroChange(p.change, s.change_kind, s.unit)}</td>
                  {s.overlay && <td className={cx(td, "text-fg-2")}>{ov ? macroValue(ov.value, s.overlay.unit) : "—"}</td>}
                  <td className={cx(td, "font-sans text-muted max-sm:hidden")}
                    title={p.published ? (p.published_est ? "Ngày ước tính theo thông lệ của nguồn" : "Ngày nguồn công bố hoặc ngày hệ thống lấy được số") : undefined}>
                    {p.published ? `${p.published_est ? "~" : ""}${fmtDate(p.published)}` : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }
}

const COLLAPSE_KEY = "macro-vn-collapsed";
const DEFAULT_COLLAPSED = ["pinned"];   // thứ tự trên Tổng quan thu gọn sẵn: không lặp lại danh sách bên dưới
const collapseListeners = new Set<() => void>();
let collapseCache: { raw: string | null; value: string[] } = { raw: null, value: DEFAULT_COLLAPSED };

/** Nhóm đã thu gọn ở cột trái, nhớ trong localStorage; chưa lưu thì dùng mặc định. */
function readCollapsed(): string[] {
  const raw = localStorage.getItem(COLLAPSE_KEY);
  if (raw !== collapseCache.raw) {
    let value: unknown = DEFAULT_COLLAPSED;
    if (raw != null) try { value = JSON.parse(raw); } catch { /* giá trị hỏng: dùng mặc định */ }
    collapseCache = { raw, value: Array.isArray(value) ? value : DEFAULT_COLLAPSED };
  }
  return collapseCache.value;
}
const useCollapsed = () => useSyncExternalStore((fn) => { collapseListeners.add(fn); return () => collapseListeners.delete(fn); }, readCollapsed, () => DEFAULT_COLLAPSED);
function saveCollapsed(next: string[]) {
  localStorage.setItem(COLLAPSE_KEY, JSON.stringify(next));
  collapseListeners.forEach((fn) => fn());
}

/** Một dòng chỉ số ở cột trái: tên, kỳ, số mới nhất, thay đổi; sao ghim chỉ hiện khi rê chuột, focus hoặc đã ghim. */
function Row({ c, selected, pinned, onSelect, onPin, busy, controls, moves, compact }: {
  c: MacroIndicator; selected: boolean; pinned: boolean; onSelect: (el: HTMLElement) => void; onPin: () => void; busy: boolean; controls: string;
  moves?: { up?: () => void; down?: () => void }; compact?: boolean;
}) {
  const status = dataStatus(c);
  return (
    <div className={cx("group relative flex items-center rounded-md transition-colors duration-150",
      selected ? "bg-raised" : "hover:bg-raised/50",
      "before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full", selected ? "before:bg-macro" : "before:bg-transparent")}>
      <button type="button" aria-pressed={selected} aria-controls={controls} disabled={!c.latest} onClick={(e) => onSelect(e.currentTarget)}
        className={cx("grid min-w-0 flex-1 cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 pr-1 pl-3 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-macro disabled:cursor-not-allowed disabled:opacity-50",
          compact ? "py-1" : "py-1.5")}>
        <span className="flex min-w-0 flex-col">
          <span className={cx("flex min-w-0 items-center gap-1.5 text-[13px] leading-snug font-medium", selected ? "text-fg" : "text-fg-2")}>
            <span className="truncate">{c.name}</span>
            {status?.tone === "warn" && <span aria-label={status.title} title={status.title} className="size-1.5 shrink-0 rounded-full bg-notice-warn" />}
          </span>
          {!compact && <span className="truncate text-xs text-muted tabular-nums">{cardPeriod(c)}</span>}
        </span>
        {c.latest && !compact ? (
          <span className="flex flex-col items-end">
            <span className="font-mono text-[13px] font-semibold whitespace-nowrap text-fg tabular-nums">{macroValue(c.latest.value, c.unit)}</span>
            {c.step ? <span className="text-[11px] text-muted">Đang hiệu lực</span> : <Delta c={c.change} kind={c.change_kind} unit={c.unit} className="text-[11px]" />}
          </span>
        ) : !c.latest ? <span className="text-xs text-faint">Chưa có số</span> : <span />}
      </button>
      {moves && (
        <span className="flex flex-col">
          <button type="button" aria-label={`Đưa ${c.name} lên trước`} disabled={busy || !moves.up} onClick={moves.up}
            className="grid h-4.5 w-5 cursor-pointer place-items-center text-muted hover:enabled:text-fg disabled:opacity-25"><ArrowUp className="size-3" aria-hidden="true" /></button>
          <button type="button" aria-label={`Đưa ${c.name} ra sau`} disabled={busy || !moves.down} onClick={moves.down}
            className="grid h-4.5 w-5 cursor-pointer place-items-center text-muted hover:enabled:text-fg disabled:opacity-25"><ArrowDown className="size-3" aria-hidden="true" /></button>
        </span>
      )}
      <button type="button" onClick={onPin} disabled={busy || !c.latest} aria-pressed={pinned}
        aria-label={pinned ? `Bỏ ghim ${c.name} khỏi Tổng quan` : `Ghim ${c.name} lên Tổng quan`} title={pinned ? "Bỏ ghim khỏi Tổng quan" : "Ghim lên Tổng quan"}
        className={cx("mr-1 grid size-8 shrink-0 cursor-pointer place-items-center rounded transition-[color,opacity] duration-150 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-macro disabled:cursor-not-allowed",
          pinned ? "text-muted hover:text-fg-2" : "text-faint opacity-0 group-hover:opacity-100 hover:text-fg-2 max-wide:opacity-60",
          !c.latest && "invisible")}>
        <Star className="size-3.5" fill={pinned ? "currentColor" : "none"} aria-hidden="true" />
      </button>
    </div>
  );
}

export function VnIndicators({ all, pinned, selected, onSelect, onSave, busy, saveError, asOf, wide, preset, setPreset, rid, focus }: {
  all: MacroIndicator[]; pinned: string[]; selected: MacroIndicator | undefined; onSelect: (k: string, el?: HTMLElement) => void;
  onSave: (next: string[] | null) => void; busy: boolean; saveError: string | null; asOf: string; wide: boolean;
  preset: PresetId | null; setPreset: (p: PresetId | null) => void; rid: string; focus?: Focus | null;
}) {
  const [q, setQ] = useState("");
  // chỉ số chưa có số mặc định ẩn ở cột trái; tìm kiếm vẫn tìm cả chỉ số chưa có số
  const [showEmpty, setShowEmpty] = useState(false);
  const emptyCount = all.filter((c) => !c.latest).length;
  const collapsed = useCollapsed();
  const toggle = (g: string) => saveCollapsed(collapsed.includes(g) ? collapsed.filter((x) => x !== g) : [...collapsed, g]);
  const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
  const match = (c: MacroIndicator) => (q ? norm(`${c.name} ${c.desc}`).includes(norm(q)) : showEmpty || !!c.latest);
  const byKey = useMemo(() => new Map(all.map((c) => [c.key, c])), [all]);
  const pinnedCards = pinned.map((k) => byKey.get(k)).filter((c): c is MacroIndicator => !!c);
  const groups = GROUP_ORDER.map((g) => ({ g, items: all.filter((c) => macroGroup(c.key) === g && match(c)) })).filter((x) => x.items.length);
  const pin = (k: string) => onSave(pinned.includes(k) ? pinned.filter((x) => x !== k) : [...pinned, k]);
  const move = (i: number, by: -1 | 1) => {
    const next = [...pinned];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onSave(next);
  };
  const panelId = `${rid}-chart`;
  const panel = selected?.latest ? (
    <div key="macro-panel" id={panelId} className="min-w-0 wide:h-full">
      <SeriesPanel c={selected} all={all} asOf={asOf} rid={rid} preset={preset} setPreset={setPreset} focus={focus} />
    </div>
  ) : null;
  const row = (c: MacroIndicator) => {
    const here = !wide && c.key === selected?.key;
    return (
      <div key={c.key} id={`${rid}-row-${c.key}`} className="scroll-mt-16 menu-top:scroll-mt-40">
        <Row c={c} selected={c.key === selected?.key} pinned={pinned.includes(c.key)} busy={busy} controls={panelId}
          onSelect={(el) => onSelect(c.key, el)} onPin={() => (pinned.includes(c.key) && pinned.length === 1 ? undefined : pin(c.key))} />
        {here && panel}
      </div>
    );
  };
  const groupHead = (key: string, label: string, n: number) => (
    <button type="button" aria-expanded={!collapsed.includes(key)} onClick={() => toggle(key)}
      className="flex h-8 w-full cursor-pointer items-center justify-between rounded px-3 text-[11px] font-semibold tracking-wide text-muted uppercase hover:text-fg-2 focus-visible:outline-2 focus-visible:outline-macro">
      <span className="flex items-center gap-1">
        <ChevronDown aria-hidden="true" className={cx("size-3.5 transition-transform duration-150", collapsed.includes(key) && "-rotate-90")} />
        {label}
      </span>
      <span className="font-normal text-faint tabular-nums">{n}</span>
    </button>
  );

  return (
    <section aria-labelledby={`${rid}-list-h`} className="grid grid-cols-1 items-start gap-4 wide:grid-cols-[minmax(280px,320px)_minmax(0,1fr)] wide:items-stretch">
      <div className="flex min-w-0 flex-col gap-1 rounded-lg border border-line bg-surface p-2 [scrollbar-color:var(--color-line-strong)_transparent] [scrollbar-width:thin] wide:sticky wide:top-14 wide:max-h-[calc(100dvh-72px)] wide:overflow-y-auto menu-top:top-40 menu-top:max-h-[calc(100dvh-176px)]">
        <h2 id={`${rid}-list-h`} className="sr-only">Danh sách chỉ số</h2>
        <label className="relative mb-1 block">
          <span className="sr-only">Tìm chỉ số</span>
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm chỉ số (CPI, tỷ giá…)"
            className="h-9 w-full rounded-md border border-line bg-sunken pr-2 pl-8 text-[13px] text-fg placeholder:text-faint focus-visible:outline-2 focus-visible:outline-macro" />
        </label>
        {saveError && <p role="alert" className="m-0 px-2 text-xs text-neg">{saveError}</p>}
        <div role="group" aria-label="Chỉ số" aria-busy={busy} className="flex min-w-0 flex-col gap-0.5">
          {groups.map(({ g, items }, gi) => (
            <div key={g} role="group" aria-label={GROUP_LABEL.vn[g as MacroGroup]} className={cx("flex flex-col gap-0.5", gi > 0 && "border-t border-line pt-1")}>
              {groupHead(g, GROUP_LABEL.vn[g as MacroGroup], items.length)}
              {!collapsed.includes(g) && items.map((c) => row(c))}
            </div>
          ))}
          {!groups.length && <p className="m-0 px-3 py-4 text-sm text-muted">Không có chỉ số nào khớp &ldquo;{q}&rdquo;.</p>}
          {!q && pinnedCards.length > 0 && (
            <div role="group" aria-label="Thứ tự trên Tổng quan" className="flex flex-col gap-0.5 border-t border-line pt-1">
              {groupHead("pinned", "Thứ tự trên Tổng quan", pinnedCards.length)}
              {!collapsed.includes("pinned") && pinnedCards.map((c) => {
                const i = pinned.indexOf(c.key);
                return (
                  <Row key={c.key} c={c} compact selected={false} pinned busy={busy} controls={panelId}
                    onSelect={(el) => onSelect(c.key, el)} onPin={() => (pinned.length === 1 ? undefined : pin(c.key))}
                    moves={{ up: i > 0 ? () => move(i, -1) : undefined, down: i < pinned.length - 1 ? () => move(i, 1) : undefined }} />
                );
              })}
            </div>
          )}
        </div>
        {emptyCount > 0 && !q && (
          <button type="button" aria-pressed={showEmpty} onClick={() => setShowEmpty((v) => !v)}
            className="mx-1 mt-1 h-8 cursor-pointer rounded px-2 text-left text-xs text-muted hover:bg-raised/50 hover:text-fg-2 focus-visible:outline-2 focus-visible:outline-macro">
            {showEmpty ? `Ẩn ${emptyCount} chỉ số chưa có số liệu` : `Hiện ${emptyCount} chỉ số chưa có số liệu`}
          </button>
        )}
        <div className="mt-1 flex items-center justify-between gap-2 border-t border-line px-2 pt-2 text-xs text-muted">
          <span className="flex items-center gap-1"><Star aria-hidden="true" className="size-3" /> ghim lên Tổng quan</span>
          <button type="button" disabled={busy} onClick={() => onSave(null)} className="cursor-pointer text-macro hover:underline disabled:cursor-progress">Khôi phục mặc định</button>
        </div>
      </div>
      {wide && panel}
    </section>
  );
}
