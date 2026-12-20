"use client";

// Tab Chỉ số của Vĩ mô Thế giới V1.1: danh sách chỉ số bên trái (thu gọn được; ô tìm dính đầu danh sách, tìm theo tên
// tiếng Việt không dấu, tiếng Anh, mã; ghim, xem gần đây, nhóm thu gọn, phím mũi tên), biểu đồ bên phải với thanh công
// cụ hai hàng (hàng 1: tên, giá trị, thay đổi, So sánh, Toàn màn hình, Xuất, Thêm; hàng 2: khoảng, ngày tùy chọn, độ
// phân giải, Đường / Cột, mốc sự kiện, Base 100 khi có chuỗi so sánh, Đặt lại) và thống kê 4 × 2 trong khoảng đang xem. Mọi số do
// `/api/macro/world/series` tính (wyckoff/macro_world.py); ở đây chỉ chọn tham số và định dạng.
import { ChevronDown, Download, Eye, EyeOff, LayoutGrid, Link2, Maximize2, Minimize2, MoreHorizontal, PanelLeftClose, PanelLeftOpen, Plus, RotateCcw, Search, SlidersHorizontal, Star, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { MacroLayoutEditor } from "../MacroLayoutEditor";
import { HelpTip } from "@/components/ui/HelpTip";
import { Card, cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { getMacroWorldSeries } from "@/lib/api";
import { fmtDate, fmtInt } from "@/lib/format";
import {
  DIR_WORD, FAV_KEY, WORLD_CODE, WORLD_GROUPS, dirOf, dirTone, pctText, trendText, useStoredList, worldChange,
  worldGroup, worldMatch, worldPeriod, worldValue, type WorldRes, type WorldSeries, type WorldSeriesLine,
type ChartFocus, } from "@/lib/macroWorld";
import type { MacroCalendar, MacroFreq, MacroIndicator, MacroOverview } from "@/lib/types";
import { DirChange } from "./DirChange";
import { SERIES_BG, WorldChart, type WorldChartHandle } from "./WorldChart";

type Range = { key: string; label: string; months: number | "ytd" | null };
const RANGES: Record<"D" | "M" | "Q", Range[]> = {
  D: [
    { key: "1t", label: "1M", months: 1 }, { key: "3t", label: "3M", months: 3 }, { key: "6t", label: "6M", months: 6 },
    { key: "ytd", label: "YTD", months: "ytd" }, { key: "1n", label: "1Y", months: 12 }, { key: "3n", label: "3Y", months: 36 },
    { key: "5n", label: "5Y", months: 60 }, { key: "10n", label: "10Y", months: 120 }, { key: "all", label: "Tất cả", months: null },
  ],
  M: [
    { key: "1n", label: "1Y", months: 12 }, { key: "3n", label: "3Y", months: 36 }, { key: "5n", label: "5Y", months: 60 },
    { key: "10n", label: "10Y", months: 120 }, { key: "all", label: "Tất cả", months: null },
  ],
  Q: [
    { key: "3n", label: "3Y", months: 36 }, { key: "5n", label: "5Y", months: 60 }, { key: "10n", label: "10Y", months: 120 },
    { key: "20n", label: "20Y", months: 240 }, { key: "all", label: "Tất cả", months: null },
  ],
};
/** Nhãn tiếng Việt của khoảng (tooltip, trình đọc màn hình) cho nhãn quốc tế 1M, 3M, 1Y... */
function rangeTitle(r: Range): string {
  if (r.months === "ytd") return "Từ đầu năm";
  if (r.months == null) return "Toàn bộ lịch sử";
  return r.months % 12 === 0 ? `${r.months / 12} năm` : `${r.months} tháng`;
}
const DEFAULT_RANGE: Record<"D" | "M" | "Q", string> = { D: "1n", M: "5n", Q: "10n" };
const RES_LABEL: Record<WorldRes, string> = { day: "Ngày", week: "Tuần", month: "Tháng", quarter: "Quý", year: "Năm" };
const RES_OF: Record<"D" | "M" | "Q", WorldRes[]> = {
  D: ["day", "week", "month", "quarter", "year"], M: ["month", "quarter", "year"], Q: ["quarter", "year"],
};
const RES_UNIT: Record<WorldRes, string> = { day: "phiên", week: "tuần", month: "tháng", quarter: "quý", year: "năm" };

// Chỉ số Việt Nam chọn được ở So sánh (wyckoff/macro_world.py VN_REFS) và VN-Index; tên đầy đủ do API trả khi vẽ.
const VN_COMPARE: { key: string; label: string }[] = [
  { key: "vnindex", label: "VN-Index" },
  { key: "vn_central_rate", label: "Tỷ giá trung tâm USD/VND" },
  { key: "vn_interbank_on", label: "Lãi suất liên ngân hàng qua đêm" },
  { key: "vn_refi_rate", label: "Lãi suất tái cấp vốn" },
  { key: "vn_cpi_yoy", label: "CPI Việt Nam so cùng kỳ" },
];
const PRESETS: [string, string][] = [
  ["usd_broad", "vnindex"], ["us_10y", "vnindex"], ["brent", "vn_cpi_yoy"], ["us_fed_rate", "vn_refi_rate"],
  ["usd_cny", "vn_central_rate"], ["us_2y", "us_10y"], ["vix", "vnindex"],
];
const MAX_COMPARE = 3;

/** Yêu cầu mở chỉ số kèm một chuỗi so sánh (ngăn Tác động: So sánh với Việt Nam); `n` tăng mỗi lần bấm. */
/** Yêu cầu mở từ tab khác, áp đúng một lần cho mỗi lần bấm (`n`): `with` thêm chuỗi so sánh (So sánh với Việt Nam),
 *  `focus` bật Mốc sự kiện và làm nổi mốc của sự kiện vừa bấm (Lịch kinh tế). */
export interface CompareRequest { key: string; with?: string; focus?: ChartFocus; n: number }

/** Công tắc gọn trên thanh công cụ (thay hộp kiểm): `role="switch"`, cả nhãn bấm được. */
function Switch({ label, on, onChange, disabled, title }: { label: string; on: boolean; onChange: (v: boolean) => void; disabled?: boolean; title?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} title={title} onClick={() => onChange(!on)}
      className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-md px-1.5 text-xs text-fg-2 transition-colors duration-150 hover:text-fg focus-visible:outline-2 focus-visible:outline-macro disabled:cursor-not-allowed disabled:opacity-50">
      <span aria-hidden="true" className={cx("relative inline-flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors duration-150", on ? "bg-macro" : "bg-line-strong")}>
        <span className={cx("size-3 rounded-full bg-fg transition-transform duration-150 motion-reduce:transition-none", on && "translate-x-3")} />
      </span>
      {label}
    </button>
  );
}

function Segment<T extends string>({ label, value, items, onChange }: { label: string; value: T; items: { key: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <span role="group" aria-label={label} className="inline-flex gap-0.5 rounded-md border border-line p-0.5">
      {items.map((x) => (
        <button key={x.key} type="button" aria-pressed={value === x.key} onClick={() => onChange(x.key)}
          className={cx("h-7 cursor-pointer rounded px-2 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-macro", value === x.key ? "bg-raised text-fg" : "text-muted hover:text-fg")}>
          {x.label}
        </button>
      ))}
    </span>
  );
}

// Chiều cao biểu đồ theo khung nhìn: phần đầu khung (tiêu đề, thanh công cụ) gọn lại nên vùng vẽ lấp tới gần đáy màn hình
// ở laptop (1366 × 768: 438px), không thấp hơn 320px, không cao quá 640px ở màn lớn; dvh để thanh địa chỉ điện thoại
// co giãn không làm biểu đồ nhảy.
const CHART_H = "h-[clamp(320px,calc(100dvh-330px),640px)]";

const freqOf = (f: MacroFreq): "D" | "M" | "Q" => (f === "D" ? "D" : f === "Q" ? "Q" : "M");
const FREQ_WORD: Record<"D" | "M" | "Q", string> = { D: "số theo phiên", M: "số theo tháng", Q: "số theo quý" };

function addMonths(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 - n, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(d, last));
  return t.toISOString().slice(0, 10);
}

function startOf(r: Range | undefined, asOf: string): string | undefined {
  if (!r || r.months == null) return undefined;
  if (r.months === "ytd") return `${asOf.slice(0, 4)}-01-01`;
  return addMonths(asOf, r.months);
}

/** Độ phân giải tự động: chuỗi ngày tới 1 năm theo phiên, tới 5 năm theo tuần, dài hơn theo tháng; chuỗi tháng, quý giữ kỳ gốc. */
function autoRes(freq: "D" | "M" | "Q", start: string | undefined, end: string): WorldRes {
  if (freq === "M") return "month";
  if (freq === "Q") return "quarter";
  if (!start) return "month";
  const days = (Date.parse(end) - Date.parse(start)) / 86_400_000;
  return days <= 400 ? "day" : days <= 1900 ? "week" : "month";
}

const chip = (on: boolean) => cx(
  "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium tabular-nums transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-macro",
  on ? "bg-macro/15 text-fg ring-1 ring-macro/60" : "text-fg-2 hover:bg-raised hover:text-fg",
);
const iconBtn = "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-line px-2.5 text-xs font-medium text-fg-2 transition-colors duration-150 hover:border-line-strong hover:text-fg focus-visible:outline-2 focus-visible:outline-macro disabled:cursor-not-allowed disabled:opacity-50";

// ---------------------------------------------------------------- danh sách chỉ số

function IndicatorList({ all, selected, onSelect, recent }: {
  all: MacroIndicator[]; selected: MacroIndicator; onSelect: (k: string) => void; recent: string[];
}) {
  const [q, setQ] = useState("");
  const [fav] = useStoredList(FAV_KEY, 20);
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const listRef = useRef<HTMLDivElement>(null);
  const usable = all.filter((c) => c.latest);
  const hits = usable.filter((c) => worldMatch(c, q));
  const byKey = new Map(usable.map((c) => [c.key, c]));
  const favs = fav.map((k) => byKey.get(k)).filter((c): c is MacroIndicator => !!c);
  const recents = recent.map((k) => byKey.get(k)).filter((c): c is MacroIndicator => !!c).slice(0, 5);

  // phím mũi tên lên xuống đi giữa các dòng đang hiện; Enter là nút bấm sẵn
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const items = [...(listRef.current?.querySelectorAll<HTMLButtonElement>("[data-item]") ?? [])];
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = items[Math.max(0, Math.min(items.length - 1, at + (e.key === "ArrowDown" ? 1 : -1)))];
    if (next) { e.preventDefault(); next.focus(); }
  }

  const row = (c: MacroIndicator, scope: string) => {
    const w = c.world;
    const d = dirOf(w?.change);
    const on = c.key === selected.key;
    return (
      <li key={`${scope}-${c.key}`}>
        <button type="button" data-item onClick={() => onSelect(c.key)} aria-current={on ? "true" : undefined}
          title={w?.change_basis ? `${c.name} · thay đổi so ${w.change_basis}` : c.name}
          className={cx(
            "relative flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-md py-1.5 pr-2.5 pl-3 text-left text-[13px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-macro",
            "before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full",
            on ? "bg-raised text-fg before:bg-macro" : "text-fg-2 hover:bg-raised/60 hover:text-fg before:bg-transparent",
          )}>
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className={cx("line-clamp-2 leading-snug", on ? "font-semibold" : "font-medium")}>{c.name}</span>
            <span className="font-mono text-xs text-faint">{WORLD_CODE[c.key] ?? c.key}</span>
          </span>
          <span className="flex shrink-0 flex-col items-end gap-0.5 font-mono text-[13px] tabular-nums">
            <span className="text-fg">{worldValue(c.latest?.value, c.unit, c.key)}</span>
            <span className={cx("text-xs", dirTone(d))}>
              {w ? (d === "flat" ? <span className="font-sans">Không đổi</span> : worldChange(w.change, c.change_kind, c.unit, w.rate)) : "—"}
            </span>
          </span>
        </button>
      </li>
    );
  };

  const searching = q.trim().length > 0;
  return (
    // Hai vùng tách biệt: ô tìm cố định (shrink-0) và danh sách tự cuộn (flex-1, min-h-0); thanh cuộn chỉ thuộc danh sách
    // nên không dòng nào trượt qua phía trên ô tìm (trước đây ô tìm dính trong một khung cuộn có padding trên).
    <div className="flex min-h-0 flex-1 flex-col gap-2" onKeyDown={onKey} ref={listRef}>
      <label className="relative block shrink-0">
        <span className="sr-only">Tìm chỉ số</span>
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-faint" aria-hidden="true" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm: lợi suất, CPI, DGS10…"
          className="h-9 w-full rounded-md border border-line bg-sunken pr-8 pl-8 text-sm text-fg placeholder:text-faint focus:border-macro focus:outline-none" />
        {searching && (
          <button type="button" aria-label="Xóa ô tìm" onClick={() => setQ("")}
            className="absolute top-1/2 right-2.5 grid size-6 -translate-y-1/2 cursor-pointer place-items-center rounded text-muted hover:text-fg">
            <X className="size-3.5" aria-hidden="true" />
          </button>
        )}
      </label>

      <div data-world-list className="scroll-thin -mr-2 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-auto pr-2 pb-1">
      {searching ? (
        hits.length ? <ul className="m-0 flex list-none flex-col gap-0.5 p-0">{hits.map((c) => row(c, "q"))}</ul>
          : <p className="m-0 px-1 text-sm text-muted">Không có chỉ số khớp “{q}”. Thử tên tiếng Anh hoặc mã FRED.</p>
      ) : (
        <>
          <section aria-label="Đã ghim" className="flex flex-col gap-1">
            <h3 className="m-0 px-1 text-xs font-semibold text-muted">Đã ghim</h3>
            {favs.length ? <ul className="m-0 flex list-none flex-col gap-0.5 p-0">{favs.map((c) => row(c, "fav"))}</ul>
              : <p className="m-0 px-1 text-xs text-muted">Bấm ☆ cạnh tên chỉ số để ghim lên đầu danh sách.</p>}
          </section>
          {recents.length > 0 && (
            <section aria-label="Xem gần đây" className="flex flex-col gap-1">
              <button type="button" aria-expanded={!closed.has("__recent")}
                onClick={() => setClosed((s) => { const n = new Set(s); if (n.has("__recent")) n.delete("__recent"); else n.add("__recent"); return n; })}
                className="flex min-h-7 cursor-pointer items-center justify-between rounded px-1 py-0.5 text-xs font-semibold text-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-macro">
                <span>Xem gần đây</span>
                <ChevronDown className={cx("size-3.5 transition-transform duration-150", closed.has("__recent") && "-rotate-90")} aria-hidden="true" />
              </button>
              {!closed.has("__recent") && <ul className="m-0 flex list-none flex-col gap-0.5 p-0">{recents.map((c) => row(c, "rec"))}</ul>}
            </section>
          )}
          {WORLD_GROUPS.map((g) => {
            const items = usable.filter((c) => worldGroup(c.key) === g.key);
            if (!items.length) return null;
            const open = !closed.has(g.key);
            return (
              <section key={g.key} className="flex flex-col gap-1">
                <button type="button" aria-expanded={open}
                  onClick={() => setClosed((s) => { const n = new Set(s); if (open) n.add(g.key); else n.delete(g.key); return n; })}
                  className="flex min-h-7 cursor-pointer items-center justify-between rounded px-1 py-0.5 text-xs font-semibold text-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-macro">
                  <span>{g.label} <span className="font-mono font-normal text-faint tabular-nums">{items.length}</span></span>
                  <ChevronDown className={cx("size-3.5 transition-transform duration-150", !open && "-rotate-90")} aria-hidden="true" />
                </button>
                {open && <ul className="m-0 flex list-none flex-col gap-0.5 p-0">{items.map((c) => row(c, g.key))}</ul>}
              </section>
            );
          })}
        </>
      )}
      </div>
      <span className="sr-only" aria-live="polite">{searching ? `${hits.length} chỉ số khớp` : ""}</span>
    </div>
  );
}

// Nút ghim ở tiêu đề biểu đồ, dùng chung kho ghim (localStorage) với danh sách
function FavButton({ k }: { k: string }) {
  const [fav, setFav] = useStoredList(FAV_KEY, 20);
  const on = fav.includes(k);
  return (
    <button type="button" aria-pressed={on} aria-label={on ? "Bỏ ghim chỉ số" : "Ghim chỉ số"} title={on ? "Bỏ ghim" : "Ghim"}
      onClick={() => setFav(on ? fav.filter((x) => x !== k) : [k, ...fav])}
      className={cx("grid size-8 cursor-pointer place-items-center rounded-md transition-colors duration-150 hover:bg-raised focus-visible:outline-2 focus-visible:outline-macro", on ? "text-notice-warn" : "text-faint hover:text-fg")}>
      <Star className="size-4" fill={on ? "currentColor" : "none"} aria-hidden="true" />
    </button>
  );
}

// ---------------------------------------------------------------- so sánh

function CompareMenu({ all, selected, compare, setCompare, onSelect }: {
  all: MacroIndicator[]; selected: MacroIndicator; compare: string[]; setCompare: (k: string[]) => void; onSelect: (k: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", off);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", off); document.removeEventListener("keydown", esc); };
  }, [open]);
  const name = (k: string) => all.find((c) => c.key === k)?.name ?? VN_COMPARE.find((v) => v.key === k)?.label ?? k;
  const full = compare.length >= MAX_COMPARE;
  const add = (k: string) => { if (!compare.includes(k) && k !== selected.key && !full) setCompare([...compare, k]); };
  const mine = PRESETS.filter((p) => p.includes(selected.key));
  const others = PRESETS.filter((p) => !p.includes(selected.key) && all.some((c) => c.key === p[0] && c.latest));
  return (
    <div className="relative" ref={box}>
      <button type="button" className={iconBtn} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((o) => !o)}>
        <Plus className="size-3.5" aria-hidden="true" />So sánh{compare.length ? <span className="font-mono tabular-nums">({compare.length})</span> : null}
      </button>
      {open && (
        <div role="dialog" aria-label="Chọn chuỗi so sánh"
          className="absolute top-full right-0 z-30 mt-1 flex max-h-[420px] w-[300px] flex-col gap-3 overflow-y-auto rounded-lg border border-line-strong bg-surface p-3 shadow-xl motion-safe:animate-dialog-in">
          {full && <p className="m-0 text-xs text-notice-warn">Đã đủ {MAX_COMPARE} chuỗi so sánh. Bỏ một chuỗi để thêm chuỗi khác.</p>}
          {mine.length > 0 && (
            <div className="flex flex-col gap-1">
              <h4 className="m-0 text-xs font-semibold text-muted">Cặp thường xem</h4>
              {mine.map((p) => {
                const other = p[0] === selected.key ? p[1] : p[0];
                return (
                  <button key={p.join()} type="button" disabled={full || compare.includes(other)} onClick={() => { add(other); setOpen(false); }}
                    className="cursor-pointer rounded px-2 py-1.5 text-left text-sm text-fg-2 hover:bg-raised hover:text-fg disabled:cursor-not-allowed disabled:opacity-50">
                    {selected.name} <span className="text-faint">với</span> {name(other)}
                  </button>
                );
              })}
            </div>
          )}
          {others.length > 0 && (
            <div className="flex flex-col gap-1">
              <h4 className="m-0 text-xs font-semibold text-muted">Cặp khác (đổi chỉ số chính)</h4>
              {others.map((p) => (
                <button key={p.join()} type="button" onClick={() => { onSelect(p[0]); setCompare([p[1]]); setOpen(false); }}
                  className="cursor-pointer rounded px-2 py-1.5 text-left text-sm text-fg-2 hover:bg-raised hover:text-fg">
                  {name(p[0])} <span className="text-faint">với</span> {name(p[1])}
                </button>
              ))}
            </div>
          )}
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-muted">Thêm chỉ số bất kỳ</span>
            <select value="" disabled={full} onChange={(e) => { if (e.target.value) { add(e.target.value); setOpen(false); } }}
              className="h-9 rounded-md border border-line bg-sunken px-2 text-sm text-fg focus:border-macro focus:outline-none disabled:opacity-50">
              <option value="">Chọn chỉ số…</option>
              <optgroup label="Việt Nam">
                {VN_COMPARE.map((v) => <option key={v.key} value={v.key} disabled={compare.includes(v.key)}>{v.label}</option>)}
              </optgroup>
              {WORLD_GROUPS.map((g) => (
                <optgroup key={g.key} label={g.label}>
                  {all.filter((c) => c.latest && worldGroup(c.key) === g.key && c.key !== selected.key).map((c) => (
                    <option key={c.key} value={c.key} disabled={compare.includes(c.key)}>{c.name}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- thống kê

function StatsGrid({ line, card, res }: { line: WorldSeriesLine; card: MacroIndicator; res: WorldRes }) {
  const st = line.stats;
  if (!st) return null;
  const w = card.world;
  const rate = w?.rate ?? false;
  const p = (pt: { period: string; last_obs?: string }) => (res === "week" && pt.last_obs ? `tuần đến ${fmtDate(pt.last_obs)}` : res === "year" ? `Năm ${pt.period.slice(0, 4)}` : worldPeriod(pt.period, res === "day" || res === "week" ? "D" : res === "quarter" ? "Q" : freqOf(line.freq)));
  const CELL = "flex min-w-0 flex-col gap-0.5 bg-surface px-3 py-2.5";
  const cell = (label: string, value: string, sub?: string, tone?: string) => (
    <div className={CELL}>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={cx("m-0 text-right font-mono text-[15px] font-medium text-fg tabular-nums", tone)}>{value}</dd>
      {sub && <dd className="m-0 text-right text-xs text-muted tabular-nums">{sub}</dd>}
    </div>
  );
  const bar = (v: number) => (
    <dd className="m-0 mt-1" aria-hidden="true">
      <span className="relative block h-1 rounded-full bg-line-strong">
        <span className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-macro ring-2 ring-surface" style={{ left: `${v}%` }} />
      </span>
    </dd>
  );
  const streak = st.streak && st.streak.n >= 2 ? `${DIR_WORD[st.streak.dir]} ${fmtInt(st.streak.n)} ${RES_UNIT[res]} liên tiếp` : "—";
  return (
    <section aria-labelledby="world-stats" className="flex flex-col gap-3">
      <h3 id="world-stats" className="m-0 text-sm font-semibold text-fg">
        Thống kê trong khoảng đang xem <span className="font-normal text-muted tabular-nums">· {fmtInt(st.n)} điểm theo {RES_LABEL[res].toLowerCase()}</span>
      </h3>
      <dl className="m-0 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-4 xl:grid-cols-8">
        {cell("Hiện tại", worldValue(st.last.value, line.unit, line.key), p(st.last) + (st.partial_last ? " · tạm tính" : ""))}
        {cell("Cao nhất", worldValue(st.max.value, line.unit, line.key), p(st.max))}
        {cell("Thấp nhất", worldValue(st.min.value, line.unit, line.key), p(st.min))}
        <div className={CELL}>
          <dt className="text-xs text-muted">Thay đổi</dt>
          <dd className="m-0 text-right font-mono text-[15px] font-medium"><DirChange c={st.change} kind={line.change_kind} unit={line.unit} rate={rate} /></dd>
          <dd className="m-0 text-right text-xs text-muted tabular-nums">từ {p(st.first)}</dd>
        </div>
        {cell("Trung bình", worldValue(st.avg, line.unit, line.key))}
        {cell("Trung vị", worldValue(st.median, line.unit, line.key))}
        <div className={CELL}>
          <dt className="text-xs text-muted">Phân vị trong khoảng</dt>
          <dd className="m-0 text-right font-mono text-[15px] font-medium text-fg tabular-nums">{st.pct != null ? `P${fmtInt(st.pct)}` : "—"}</dd>
          {st.pct != null && bar(st.pct)}
        </div>
        <div className={CELL} title={w?.pct5y ? pctText(w.pct5y) ?? undefined : "Chưa đủ 5 năm số liệu"}>
          <dt className="text-xs text-muted">Phân vị 5 năm</dt>
          <dd className="m-0 text-right font-mono text-[15px] font-medium text-fg tabular-nums">{w?.pct5y ? `P${Math.round(w.pct5y.pct)}` : "—"}</dd>
          {w?.pct5y && bar(w.pct5y.pct)}
        </div>
      </dl>
      <p className="m-0 text-xs text-muted">
        {streak !== "—" ? `${streak} (tính trên các điểm đang vẽ). ` : ""}
        Phân vị là tỷ lệ số điểm thấp hơn số cuối (P0 thấp nhất, P100 cao nhất). Điểm chưa hết kỳ ghi “tạm tính”.
      </p>
    </section>
  );
}

// ---------------------------------------------------------------- CSV

function exportCsv(data: WorldSeries) {
  // CSV cho Excel tiếng Việt: BOM, dấu `;`, số thập phân dấu phẩy, như xuất CSV của Danh mục (#66)
  const num = (v: number | undefined | null) => (v == null ? "" : String(v).replace(".", ","));
  const head = ["Chỉ số", "Kỳ", "Giá trị", "Đơn vị", "Base 100", "Tạm tính", "Nguồn"];
  const rows = data.series.flatMap((s) => s.points.map((p) => [s.name, p.period, num(p.value), s.unit, num(p.idx), p.partial ? "có" : "", s.source ?? ""]));
  const esc = (x: string) => (/[;"\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : /^[=+\-@]/.test(x) ? `'${x}` : x);
  const text = "\uFEFF" + [head, ...rows].map((r) => r.map((x) => (/^-?\d/.test(x) ? x : esc(x))).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `vi-mo-the-gioi-${data.series.map((s) => s.key).join("-")}-${data.res}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------------------------------------------------------------- tab

export function WorldIndicators({ all, selected, onSelect, recent, wide, asOf, rid, calendar, compareReq, data: overview, onLayout, editLayout, onEditLayout }: {
  data: MacroOverview; onLayout: (data: MacroOverview) => void; editLayout?: boolean; onEditLayout?: (v: boolean) => void;
  all: MacroIndicator[]; selected: MacroIndicator; onSelect: (k: string) => void; recent: string[]; wide: boolean;
  asOf: string; rid: string; calendar: MacroCalendar | null | undefined; compareReq?: CompareRequest | null;
}) {
  const f = freqOf(selected.freq);
  const [rangeKey, setRangeKey] = useState<string>(DEFAULT_RANGE[f]);
  const [custom, setCustom] = useState<{ start: string; end: string } | null>(null);
  const [resPick, setResPick] = useState<WorldRes | "auto">("auto");
  const [compare, setCompare] = useState<string[]>([]);
  const [base100, setBase100] = useState(false);
  const [events, setEvents] = useState(false);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  // kết quả lần tải gần nhất kèm khóa yêu cầu: khóa khác yêu cầu đang xem nghĩa là đang tải (giữ chuỗi cũ, làm mờ)
  const [result, setResult] = useState<{ req: string; ok: boolean; data: WorldSeries | null }>({ req: "", ok: false, data: null });
  const [attempt, setAttempt] = useState(0);
  const [full, setFull] = useState(false);
  const [kind, setKind] = useState<"line" | "column">("line");
  const [listOpen, setListOpen] = useState(true);
  const [more, setMore] = useState(false);
  const [copied, setCopied] = useState(false);
  // Điện thoại: hàng Thiết lập (độ phân giải, Đường / Cột, Mốc sự kiện, Base 100, Đặt lại) và dòng thông tin phụ thu gọn
  const [opts, setOpts] = useState(false);
  const [metaOpen, setMetaOpen] = useState(false);
  const chartRef = useRef<WorldChartHandle>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!more) return;
    const off = (e: MouseEvent) => { if (!moreRef.current?.contains(e.target as Node)) setMore(false); };
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape") setMore(false); };
    document.addEventListener("mousedown", off);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", off); document.removeEventListener("keydown", esc); };
  }, [more]);
  const frameRef = useRef<HTMLDivElement>(null);

  // đổi chỉ số chính: khoảng, độ phân giải về mặc định theo tần suất mới; chuỗi so sánh trùng chỉ số chính bị bỏ
  const [shown, setShown] = useState(selected.key);
  if (shown !== selected.key) {
    setShown(selected.key);
    const nf = freqOf(selected.freq);
    if (!RANGES[nf].some((r) => r.key === rangeKey)) setRangeKey(DEFAULT_RANGE[nf]);
    if (resPick !== "auto" && !RES_OF[nf].includes(resPick)) setResPick("auto");
    if (compare.includes(selected.key)) setCompare(compare.filter((k) => k !== selected.key));
  }
  // mở từ ngăn Tác động "So sánh với Việt Nam": thêm chuỗi Việt Nam đúng một lần cho mỗi lần bấm
  if (editLayout && !listOpen) setListOpen(true);
  const [reqSeen, setReqSeen] = useState(0);
  const [focus, setFocus] = useState<{ key: string; at: ChartFocus } | null>(null);
  if (compareReq && compareReq.n !== reqSeen && compareReq.key === selected.key) {
    setReqSeen(compareReq.n);
    if (compareReq.with) { setCompare([compareReq.with]); setHidden(new Set()); }
    if (compareReq.focus) { setEvents(true); setFocus({ key: selected.key, at: compareReq.focus }); }
  }
  // mốc làm nổi chỉ thuộc chỉ số đã mở từ sự kiện; đổi chỉ số chính hoặc tắt Mốc sự kiện thì thôi
  const chartFocus = focus && focus.key === selected.key && events ? focus.at : null;

  function resetAll() {
    setRangeKey(DEFAULT_RANGE[f]); setCustom(null); setResPick("auto"); setCompare([]); setBase100(false);
    setEvents(false); setHidden(new Set()); setKind("line"); setFocus(null);
  }
  const ranges = RANGES[f];
  const range = ranges.find((r) => r.key === rangeKey);
  const start = custom ? custom.start : startOf(range, asOf);
  const end = custom ? custom.end : undefined;
  const res: WorldRes = resPick === "auto" ? autoRes(f, start, end ?? asOf) : resPick;
  const keys = useMemo(() => [selected.key, ...compare], [selected.key, compare]);
  const useBase = base100 && compare.length > 0;

  const req = JSON.stringify([keys, start, end, res, useBase, attempt]);
  useEffect(() => {
    const ctl = new AbortController();
    getMacroWorldSeries(keys, { start, end, res, base100: useBase }, ctl.signal)
      .then((data) => setResult({ req, ok: true, data }))
      .catch(() => { if (!ctl.signal.aborted) setResult((r) => ({ req, ok: false, data: r.data })); });
    return () => ctl.abort();
  }, [req, keys, start, end, res, useBase]);
  const state = { status: result.req !== req ? "loading" : result.ok ? "ok" : "error", data: result.data } as const;

  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === frameRef.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const toggleFull = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void frameRef.current?.requestFullscreen?.();
  }, []);

  const data = state.data;
  const fresh = data && data.series[0]?.key === selected.key ? data : null;
  const w = selected.world;
  const next = calendar?.upcoming.find((e) => e.card === selected.key);
  const trend = w ? trendText(w.trend) : null;
  const invalid = fresh?.series.filter((s) => s.base_invalid).map((s) => s.name) ?? [];
  const partial = fresh?.series.some((s) => s.points.some((p) => p.partial));
  const resOptions = RES_OF[f];

  // Thông tin chính (kỳ, tần suất, ngày công bố, nguồn) luôn hiện; thông tin phụ (xu hướng, kỳ tới) trên điện thoại nằm sau
  // nút Chi tiết để thanh công cụ và biểu đồ lên sớm.
  const metaMain = `${worldPeriod(selected.latest?.period, selected.freq)}` + ` · ${FREQ_WORD[f]}`
    + (w?.release_date && selected.freq !== "D" ? ` · công bố ${fmtDate(w.release_date)}${w.release_estimated ? " (ước tính)" : ""}` : "")
    + (selected.source ? ` · ${selected.source}` : "");
  const metaMore = [trend, next ? `kỳ tới ${fmtDate(next.local_date ?? next.date)}${next.local_time ? ` ${next.local_time} giờ VN` : ""}` : null].filter(Boolean).join(" · ");
  const header = (
    // Hàng 1: tên, mã, ghim, giải thích bên trái, nút hành động bên phải (không xuống hàng riêng); hàng 2: giá trị, thay
    // đổi, kỳ so sánh, thông tin. Tên dài thì cắt bằng dấu … (đủ tên ở title và ô chọn chỉ số).
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1">
          {/* điện thoại: tên đã ở ô chọn chỉ số ngay trên khung nên chỉ đọc cho trình đọc màn hình (toàn màn hình vẫn hiện) */}
          <h2 title={selected.name} className={cx("m-0 min-w-0 truncate text-lg font-semibold text-fg", !full && "max-md:sr-only")}>{selected.name}</h2>
          <span className="ml-1 shrink-0 rounded bg-sunken px-1.5 py-0.5 font-mono text-xs text-fg-2 max-md:ml-0">{WORLD_CODE[selected.key] ?? selected.key}</span>
          <FavButton k={selected.key} />
          {selected.desc && (
            <HelpTip term={selected.name} icon align="left">
              {selected.desc}
              {w?.aggregation ? ` Cách tính: ${w.aggregation}.` : ""}
            </HelpTip>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {wide && !listOpen && (
            <button type="button" className={iconBtn} onClick={() => setListOpen(true)} aria-label="Hiện danh sách chỉ số">
              <PanelLeftOpen className="size-3.5" aria-hidden="true" />Danh sách
            </button>
          )}
          <CompareMenu all={all} selected={selected} compare={compare} setCompare={(k) => { setCompare(k); setHidden(new Set()); }} onSelect={onSelect} />
          <button type="button" className={iconBtn} onClick={toggleFull} aria-pressed={full} aria-label={full ? "Thoát toàn màn hình" : "Toàn màn hình"} title={full ? "Thoát toàn màn hình" : "Toàn màn hình"}>
            {full ? <Minimize2 className="size-3.5" aria-hidden="true" /> : <Maximize2 className="size-3.5" aria-hidden="true" />}
          </button>
          <button type="button" className={cx(iconBtn, "max-md:hidden")} disabled={!fresh} onClick={() => fresh && exportCsv(fresh)} title="Xuất CSV các chuỗi đang vẽ">
            <Download className="size-3.5" aria-hidden="true" />CSV
          </button>
          <div className="relative" ref={moreRef}>
            <button type="button" className={iconBtn} aria-label="Thêm" aria-expanded={more} aria-haspopup="menu" onClick={() => setMore((v) => !v)}>
              <MoreHorizontal className="size-4" aria-hidden="true" />
            </button>
            {more && (
              <div role="menu" className="absolute top-full right-0 z-30 mt-1 flex w-56 flex-col rounded-lg border border-line-strong bg-surface p-1 shadow-xl motion-safe:animate-dialog-in">
                <button type="button" role="menuitem" disabled={!fresh} onClick={() => { if (fresh) exportCsv(fresh); setMore(false); }}
                  className="flex h-9 cursor-pointer items-center gap-2 rounded px-2 text-left text-[13px] text-fg-2 hover:bg-raised hover:text-fg disabled:opacity-50 md:hidden">
                  <Download className="size-4" aria-hidden="true" />Xuất CSV
                </button>
                <button type="button" role="menuitem" onClick={() => { void navigator.clipboard?.writeText(window.location.href).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }); setMore(false); }}
                  className="flex h-9 cursor-pointer items-center gap-2 rounded px-2 text-left text-[13px] text-fg-2 hover:bg-raised hover:text-fg">
                  <Link2 className="size-4" aria-hidden="true" />Sao chép liên kết
                </button>
                <button type="button" role="menuitem" onClick={() => { resetAll(); setMore(false); }}
                  className="flex h-9 cursor-pointer items-center gap-2 rounded px-2 text-left text-[13px] text-fg-2 hover:bg-raised hover:text-fg">
                  <RotateCcw className="size-4" aria-hidden="true" />Về thiết lập mặc định
                </button>
              </div>
            )}
            <span role="status" className={cx("pointer-events-none absolute top-full right-0 mt-1 rounded bg-raised px-2 py-1 text-xs whitespace-nowrap text-fg shadow", !copied && "hidden")}>Đã sao chép liên kết</span>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 tabular-nums">
        <span className="font-mono text-[26px] leading-none font-semibold text-fg max-md:text-2xl">{worldValue(selected.latest?.value, selected.unit, selected.key)}</span>
        <DirChange c={w?.change} kind={selected.change_kind} unit={selected.unit} rate={w?.rate ?? false} className="font-mono text-sm font-medium" />
        {w?.change_basis && <span className="text-xs text-fg-2">so {w.change_basis}</span>}
        <span aria-hidden="true" className="text-faint max-xl:hidden">·</span>
        <span className="text-[13px] text-fg-2 max-xl:basis-full max-md:text-xs">
          {metaMain}
          {metaMore && <span className="max-md:hidden"> · {metaMore}</span>}
          {metaMore && (
            <button type="button" aria-expanded={metaOpen} onClick={() => setMetaOpen((v) => !v)}
              className="ml-1.5 cursor-pointer rounded text-macro underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-macro md:hidden">
              {metaOpen ? "Thu gọn" : "Chi tiết"}
            </button>
          )}
          {metaMore && metaOpen && <span className="mt-0.5 block md:hidden">{metaMore}</span>}
        </span>
      </div>
    </div>
  );

  const optCount = (resPick !== "auto" ? 1 : 0) + (kind !== "line" ? 1 : 0) + (events ? 1 : 0) + (useBase ? 1 : 0);
  const toolbar = (
    // Màn rộng: một hàng (khoảng, độ phân giải, kiểu, Mốc sự kiện, Base 100, Đặt lại). Điện thoại: khoảng thời gian một
    // hàng cuộn ngang + nút Thiết lập; phần còn lại mở dưới hàng đó khi bấm (không tự xuống 4–5 hàng).
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-y border-line py-1 max-xl:gap-x-2">
      <div role="group" aria-label="Khoảng thời gian" className="flex items-center gap-0.5 max-md:-ml-1 max-md:min-w-0 max-md:flex-1 max-md:overflow-x-auto max-md:pl-1 max-md:[scrollbar-width:none] md:flex-wrap">
        {ranges.map((r) => (
          <button key={r.key} type="button" aria-pressed={!custom && rangeKey === r.key} className={cx(chip(!custom && rangeKey === r.key), "shrink-0")}
            title={rangeTitle(r)} aria-label={`${r.label}: ${rangeTitle(r)}`}
            onClick={() => { setCustom(null); setRangeKey(r.key); }}>{r.label}</button>
        ))}
        <button type="button" aria-pressed={!!custom} className={cx(chip(!!custom), "shrink-0")}
          onClick={() => setCustom(custom ?? { start: start ?? addMonths(asOf, 12), end: asOf })}>Tùy chọn</button>
      </div>
      <button type="button" aria-expanded={opts} aria-controls={`${rid}-chart-opts`} onClick={() => setOpts((v) => !v)}
        aria-label={optCount ? `Thiết lập biểu đồ, ${optCount} khác mặc định` : "Thiết lập biểu đồ"}
        className={cx(iconBtn, "shrink-0 md:hidden", (opts || optCount > 0) && "border-macro/60 text-fg")}>
        <SlidersHorizontal className="size-3.5" aria-hidden="true" />
        {optCount > 0 && <span className="font-mono tabular-nums">{optCount}</span>}
      </button>
      {custom && (
        <span className="flex items-center gap-1 text-xs text-muted max-md:w-full">
          <label className="sr-only" htmlFor={`${rid}-from`}>Từ ngày</label>
          <input id={`${rid}-from`} type="date" value={custom.start} max={custom.end}
            onChange={(e) => e.target.value && setCustom({ ...custom, start: e.target.value })}
            className="h-8 rounded-md border border-line bg-sunken px-2 font-mono text-xs text-fg tabular-nums" />
          –
          <label className="sr-only" htmlFor={`${rid}-to`}>Đến ngày</label>
          <input id={`${rid}-to`} type="date" value={custom.end} min={custom.start} max={asOf}
            onChange={(e) => e.target.value && setCustom({ ...custom, end: e.target.value })}
            className="h-8 rounded-md border border-line bg-sunken px-2 font-mono text-xs text-fg tabular-nums" />
        </span>
      )}
      <div id={`${rid}-chart-opts`} className={cx("flex flex-wrap items-center gap-x-3 gap-y-2 max-md:w-full max-md:border-t max-md:border-line max-md:pt-2 md:contents", !opts && "max-md:hidden")}>
        <span aria-hidden="true" className="h-5 w-px bg-line max-md:hidden" />
        <label className="flex items-center gap-1.5 text-xs" title="Độ phân giải của các điểm vẽ">
          <span className="sr-only">Độ phân giải</span>
          <select value={resPick} onChange={(e) => setResPick(e.target.value as WorldRes | "auto")}
            className="h-8 cursor-pointer rounded-md border border-line bg-sunken px-2 text-xs text-fg focus-visible:outline-2 focus-visible:outline-macro">
            <option value="auto">Tự động ({RES_LABEL[res]})</option>
            {resOptions.map((r) => <option key={r} value={r}>{RES_LABEL[r]}</option>)}
          </select>
        </label>
        <span aria-hidden="true" className="h-5 w-px bg-line max-md:hidden" />
        <Segment label="Kiểu biểu đồ" value={kind} onChange={setKind} items={[{ key: "line", label: "Đường" }, { key: "column", label: "Cột" }]} />
        <span aria-hidden="true" className="h-5 w-px bg-line max-md:hidden" />
        <Switch label="Mốc sự kiện" on={events} onChange={setEvents} title="FOMC, CPI, báo cáo việc làm, Fed đổi lãi suất" />
        {compare.length > 0 && <Switch label="Base 100" on={base100} onChange={setBase100} title="Đưa mọi chuỗi về 100 tại điểm đầu khoảng" />}
        {/* md–xl: chỉ biểu tượng để thanh công cụ không tự xuống hàng chỉ vì nút này */}
        <button type="button" className={cx(iconBtn, "ml-auto border-transparent")} onClick={() => chartRef.current?.reset()} title="Về khung đầy đủ của khoảng đang chọn" aria-label="Đặt lại khung biểu đồ">
          <RotateCcw className="size-3.5" aria-hidden="true" /><span className="md:max-xl:hidden">Đặt lại</span>
        </button>
      </div>
    </div>
  );

  const legend = compare.length > 0 && (
    <ul className="m-0 flex list-none flex-wrap items-center gap-2 p-0 text-xs">
      {keys.map((k, i) => {
        const line = fresh?.series.find((s) => s.key === k);
        const name = line?.name ?? all.find((c) => c.key === k)?.name ?? VN_COMPARE.find((v) => v.key === k)?.label ?? k;
        const off = hidden.has(k);
        return (
          <li key={k} className={cx("flex items-center gap-1 rounded-md border border-line py-0.5 pr-1 pl-2", off && "opacity-50")}>
            <span aria-hidden="true" className={cx("h-0.5 w-3 rounded", SERIES_BG[i])} />
            <span className="text-fg-2">{name}{line && i > 0 && line.unit !== fresh?.series[0]?.unit && !useBase ? <span className="text-faint"> · trục trái</span> : null}</span>
            {i > 0 && (
              <>
                <button type="button" aria-label={off ? `Hiện ${name}` : `Ẩn ${name}`} aria-pressed={!off}
                  onClick={() => setHidden((s) => { const n = new Set(s); if (off) n.delete(k); else n.add(k); return n; })}
                  className="grid size-6 cursor-pointer place-items-center rounded text-muted hover:bg-raised hover:text-fg">
                  {off ? <EyeOff className="size-3.5" aria-hidden="true" /> : <Eye className="size-3.5" aria-hidden="true" />}
                </button>
                <button type="button" aria-label={`Bỏ ${name}`} onClick={() => setCompare(compare.filter((x) => x !== k))}
                  className="grid size-6 cursor-pointer place-items-center rounded text-muted hover:bg-raised hover:text-fg">
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </>
            )}
          </li>
        );
      })}
      <li>
        <button type="button" onClick={() => { setCompare([]); setBase100(false); setHidden(new Set()); }}
          className="cursor-pointer rounded px-1.5 py-1 text-xs text-muted underline-offset-2 hover:text-fg hover:underline">Bỏ so sánh</button>
      </li>
    </ul>
  );

  const body = !fresh && state.status === "loading" ? (
    <div className="flex flex-col gap-2" aria-busy="true">
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className={cx("w-full", full ? "h-[70vh]" : CHART_H)} />
    </div>
  ) : !fresh && state.status === "error" ? (
    <div role="alert" className="flex min-h-[380px] flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-line text-center">
      <p className="m-0 text-sm text-fg-2">Không tải được chuỗi số liệu của {selected.name}.</p>
      <p className="m-0 text-xs text-muted">Có thể máy chủ đang bận hoặc mạng gián đoạn.</p>
      <button type="button" className={iconBtn} onClick={() => setAttempt((n) => n + 1)}>Thử lại</button>
    </div>
  ) : fresh ? (
    <div className={cx("relative flex flex-col gap-2 transition-opacity duration-150", state.status === "loading" && "opacity-60")}>
      {state.status === "error" && (
        <p role="alert" className="m-0 flex items-center gap-2 text-xs text-notice-warn">
          Không tải được khoảng mới, đang hiện khoảng trước.
          <button type="button" className="cursor-pointer underline" onClick={() => setAttempt((n) => n + 1)}>Thử lại</button>
        </p>
      )}
      <WorldChart ref={chartRef} data={fresh} base100={useBase} hidden={hidden} events={events} kind={kind} focus={chartFocus}
        className={full ? "h-[calc(100dvh-160px)]" : CHART_H} />
    </div>
  ) : null;

  const notes = fresh && (
    <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-xs text-muted">
      {selected.freq === "D" && res !== "day" && w?.chart_aggregation && <li>Xem theo {RES_LABEL[res].toLowerCase()}: {res === "week" ? "phiên cuối tuần" : w.chart_aggregation.toLowerCase()} của số theo phiên.</li>}
      {partial && <li>Điểm cuối thuộc kỳ chưa kết thúc tới {fmtDate(asOf)} là tạm tính.</li>}
      {useBase && fresh.base && <li>Base 100: mọi chuỗi đưa về 100 tại điểm đầu không trước {fmtDate(fresh.base)}.</li>}
      {useBase && invalid.length > 0 && <li>{invalid.join(", ")} là tỷ lệ %, không đưa về Base 100: vẽ theo giá trị ở trục trái.</li>}
      {events && <li>Mốc ở dải sát trục thời gian: chấm xám là quyết định FOMC (ngày theo giờ New York), công bố CPI, báo cáo việc làm; chấm vàng là Fed đổi lãi suất{chartFocus ? "; chấm xanh lớn là sự kiện vừa mở từ Lịch kinh tế" : ""} (ngày chính thức, không có mốc ước tính). Rê chuột lên biểu đồ để xem tên mốc.</li>}
      <li>Kéo để dời, cuộn chuột để phóng to; mỗi chuỗi giữ ngày quan sát thật, không nội suy.</li>
    </ul>
  );

  return (
    <div className={cx("grid min-w-0 gap-5 max-md:gap-3", wide && listOpen && "grid-cols-[clamp(280px,21vw,320px)_minmax(0,1fr)]")}>
      {wide ? listOpen && (
        <Card className="sticky top-14 flex max-h-[calc(100vh-80px)] flex-col gap-2 self-start overflow-hidden px-3 pt-3 menu-top:top-40 menu-top:max-h-[calc(100vh-176px)] [&>[role=group]]:scroll-thin [&>[role=group]]:min-h-0 [&>[role=group]]:overflow-y-auto">
          <div className="flex shrink-0 items-center justify-between">
            <span className="text-xs font-semibold text-muted">Chỉ số <span className="font-mono font-normal tabular-nums">{all.filter((c) => c.latest).length}</span></span>
            <button type="button" onClick={() => setListOpen(false)} aria-label="Thu gọn danh sách chỉ số" title="Thu gọn danh sách"
              className="grid size-7 cursor-pointer place-items-center rounded text-muted hover:bg-raised hover:text-fg focus-visible:outline-2 focus-visible:outline-macro">
              <PanelLeftClose className="size-4" aria-hidden="true" />
            </button>
          </div>
          <MacroLayoutEditor data={overview} onLayout={onLayout} editing={editLayout} onEditing={onEditLayout}>
            <IndicatorList all={all} selected={selected} onSelect={onSelect} recent={recent} />
          </MacroLayoutEditor>
        </Card>
      ) : (
        <div className="flex min-w-0 flex-col gap-2">
          {/* Màn hẹp: ô chọn chỉ số và nút Tùy chỉnh thẻ Tổng quan trên một hàng (không thêm hàng "Thẻ Tổng quan") */}
          <MacroLayoutEditor data={overview} onLayout={onLayout} editing={editLayout} onEditing={onEditLayout} hideHeader>
            <div className="flex items-center gap-2">
              <label className="min-w-0 flex-1">
                <span className="sr-only">Chỉ số</span>
                <select value={selected.key} onChange={(e) => onSelect(e.target.value)}
                  className="h-10 w-full rounded-md border border-line bg-sunken px-2 text-sm font-medium text-fg focus:border-macro focus:outline-none">
                  {WORLD_GROUPS.map((g) => (
                    <optgroup key={g.key} label={g.label}>
                      {all.filter((c) => c.latest && worldGroup(c.key) === g.key).map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
                    </optgroup>
                  ))}
                </select>
              </label>
              <button type="button" onClick={() => onEditLayout?.(true)} aria-label="Tùy chỉnh thẻ Tổng quan" title="Tùy chỉnh thẻ Tổng quan"
                className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-line px-3 text-xs font-medium text-fg-2 transition-colors duration-150 hover:border-line-strong hover:text-fg focus-visible:outline-2 focus-visible:outline-macro">
                <LayoutGrid className="size-4" aria-hidden="true" /><span className="max-sm:hidden">Tùy chỉnh thẻ</span>
              </button>
            </div>
          </MacroLayoutEditor>
        </div>
      )}
      <div className="flex min-w-0 flex-col gap-5">
        <Card className="max-md:p-3 sm:pt-4">
          <div ref={frameRef} className={cx("flex flex-col gap-2", full && "h-screen overflow-y-auto bg-surface p-5 max-md:p-3")}>
            {header}
            {toolbar}
            {legend}
            {body}
            {notes}
          </div>
        </Card>
        {fresh?.series[0] && (
          <Card className={cx("transition-opacity duration-150", state.status === "loading" && "opacity-60")}><StatsGrid line={fresh.series[0]} card={selected} res={fresh.res} /></Card>
        )}
        {!fresh && state.status === "loading" && (
          <Card><div className="grid grid-cols-2 gap-px sm:grid-cols-4 xl:grid-cols-8">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-16" />)}</div></Card>
        )}
      </div>
    </div>
  );
}
