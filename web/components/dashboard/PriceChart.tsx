"use client";

// Biểu đồ nến + khối lượng tương tác (TradingView Lightweight Charts): zoom, kéo, co giãn trục.
// Toàn bộ lịch sử nằm trong `bars`; khung nhìn mặc định bắt đầu từ `view_from`.
import type { Logical, Time } from "lightweight-charts";
import { ChevronDown, ChevronLeft, ChevronRight, Eraser, HelpCircle, ListFilter, Maximize2, Minimize2, MoreHorizontal, Plus, Radio, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { SetQuote, type HeaderQuote } from "@/components/layout/QuoteContext";
import { Card, cx } from "@/components/ui/Card";
import { ScrollEdges } from "@/components/ui/ScrollEdges";
import { fmtDateShort, fmtPrice, fmtTime } from "@/lib/format";
import { useTheme } from "@/lib/useTheme";
import type { Analysis, RealtimeBar } from "@/lib/types";
import { useRealtime } from "@/lib/useRealtime";
import { useScrollEdges } from "@/lib/useScrollEdges";
import { useChartActive, useChartFocus } from "./ChartFocus";
import { ChartHover, createHoverStore, LIVE_NOTE, type Live } from "./ChartHover";
import {
  applyData, applyOverlays, applyVolume, createPriceChart, resetPriceScale, resizeChart, RIGHT_GAP, setFocus, watchCanvas,
  type LayerId, type Layers, type PriceChartHandle, type Span,
} from "./priceChartEngine";
import { baseKind, currentRange, KindBadge } from "./wyckoffUi";
import type { FocusSpec } from "./chartPrimitives";
import { sameIsoWeek } from "./chartTime";

const MIN_VISIBLE_BARS = 10;
const ZOOM_STEP = 1.25;

/** Nến realtime trên biểu đồ. Khung tuần cùng tuần với nến cuối thì thay nến cuối (API đã gộp cả tuần), còn lại nối thêm. */
function placeLive(d: Analysis, rt: RealtimeBar | null): Live | null {
  if (rt?.status !== "live" || !rt.bar) return null;
  const last = d.bars[d.bars.length - 1];
  if (!last) return null;
  if (d.timeframe === "1W" && sameIsoWeek(last.t, rt.bar.t)) return { bar: rt.bar, index: d.bars.length - 1, time: last.t };
  if (rt.bar.t <= last.t) return null;
  return { bar: rt.bar, index: d.bars.length, time: rt.bar.t };
}
type PresetId = "default" | "3m" | "6m" | "1y" | "3y" | "all";

const PRESETS: { id: PresetId; label: string; months?: number }[] = [
  { id: "default", label: "Mặc định" },
  { id: "3m", label: "3T", months: 3 },
  { id: "6m", label: "6T", months: 6 },
  { id: "1y", label: "1N", months: 12 },
  { id: "3y", label: "3N", months: 36 },
  { id: "all", label: "Tất cả" },
];

// Khung nhìn Mặc định (10/12/2026, như mockup): khoảng 5 tháng nến ngày gần nhất (80 nến tuần), nến đủ to để đọc TR và
// nhãn sự kiện; nới về trước để thấy trọn TR hiện tại (thêm vài nến trước biên trái), tối đa MAX_DEFAULT_BARS nến
const DEFAULT_BARS: Record<string, number> = { "1D": 110, "1W": 80 };
const MAX_DEFAULT_BARS = 220;
const RANGE_LEAD = 8;

function defaultSpan(d: Analysis, to: number): Span {
  const n = d.bars.length;
  let from = n - (DEFAULT_BARS[d.timeframe] ?? 110);
  const tr = currentRange(d);
  if (tr && tr.range.i0 - RANGE_LEAD < from) from = Math.max(tr.range.i0 - RANGE_LEAD, n - MAX_DEFAULT_BARS);
  return { from: Math.max(from, 0), to };
}

function presetSpan(id: PresetId, d: Analysis): Span {
  const n = d.bars.length;
  const to = n - 1 + RIGHT_GAP;
  const months = PRESETS.find((p) => p.id === id)?.months;
  if (id === "default") return defaultSpan(d, to);
  if (!months) return { from: 0, to };
  const cutoff = new Date(`${d.bars[n - 1].t}T00:00:00Z`);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - months);
  const iso = cutoff.toISOString().slice(0, 10);
  const from = d.bars.findIndex((b) => b.t >= iso);
  return { from: Math.max(from, 0), to };
}

const LIVE_TEXT: Record<RealtimeBar["status"], ((rt: RealtimeBar) => string) | null> = {
  live: (rt) => `Trực tiếp · cập nhật ${fmtTime(rt.updated)}`,
  waiting: () => "Chờ lệnh khớp đầu tiên",
  held: () => "Giá hôm nay đã điều chỉnh, chờ đồng bộ",
  closed: null,
};

/** Giá và nhãn trạng thái cho thanh mã: giá khớp realtime khi có, còn lại là giá đóng cửa nến cuối so với nến trước.
 *  Cùng một lần hỏi realtime với nến đang hình thành trên biểu đồ (`useRealtime` trong PriceChart) nên giá ở thanh mã và
 *  biểu đồ luôn khớp nhau. `stale`: lần hỏi gần nhất lỗi: giữ số cuối nhưng ghi rõ Mất kết nối, không ghi Trực tiếp. */
export function headerQuote(d: Analysis, rt: RealtimeBar | null, stale = false): HeaderQuote {
  const last = d.bars[d.bars.length - 1];
  const prev = d.bars.length > 1 ? d.bars[d.bars.length - 2] : null;
  const q = rt?.quote ?? null;
  const statusText = rt ? LIVE_TEXT[rt.status]?.(rt) : null;
  const badge: HeaderQuote["badge"] = q && rt?.status === "live"
    ? stale
      ? { text: `Mất kết nối · ${fmtTime(q.updated)}`, live: false, kind: "stale", title: `Không nhận được giá mới, đang thử lại. Số đang hiện là giá khớp lúc ${fmtTime(q.updated)}, chỉ để tham khảo.` }
      : { text: `Trực tiếp · ${fmtTime(q.updated)}`, live: true, kind: "live", title: "Giá khớp trên sàn trong phiên, chưa vào dữ liệu phân tích" }
    : statusText
      ? { text: statusText, live: false, kind: "note", title: rt?.note ?? undefined }
      : { text: `Đóng cửa ${fmtDateShort(last.t, "full")}`, live: false, kind: "close", title: `Giá đóng cửa ${d.timeframe === "1W" ? "nến tuần" : "phiên"} cuối đã phân tích, so với nến trước` };
  return {
    symbol: d.symbol,
    price: q?.price ?? last.c,
    change: q ? q.change : prev ? last.c - prev.c : null,
    changePct: q ? q.change_pct : prev ? (last.c / prev.c - 1) * 100 : null,
    badge,
  };
}

// Mặc định chỉ TR, sự kiện và khối lượng để biểu đồ thoáng (10/12/2026); pha, mức giá, EMA bật bằng nút lớp
const DEFAULT_LAYERS: Layers = { range: true, phase: false, events: true, levels: false, ema: false, volume: true, vsa: true, rejected: false };
// Biểu đồ sạch: chỉ nến và khối lượng; khối lượng bật / tắt riêng
const CLEAN_LAYERS: Layers = { range: false, phase: false, events: false, levels: false, ema: false, volume: true, vsa: false, rejected: false };
const isClean = (l: Layers) => (Object.keys(l) as LayerId[]).every((k) => k === "volume" || !l[k]);

/** Nút bật / tắt lớp vẽ trên biểu đồ (nhãn ngắn trên nút, tên đủ ở aria-label và title). Lớp "Sự kiện bị bác bỏ" nằm
 *  trong hộp Loại sự kiện; tắt "Sự kiện Wyckoff" thì lớp đó không còn tác dụng. */
function layerList(periods: [number, number]): { id: LayerId; label: string; short: string; hint: string }[] {
  return [
    { id: "range", label: "Vùng TR", short: "TR", hint: "Vùng giao dịch (trading range)" },
    { id: "phase", label: "Pha & giai đoạn", short: "Pha", hint: "Dải nền pha A–E và dải giai đoạn ở đáy biểu đồ" },
    { id: "events", label: "Sự kiện Wyckoff", short: "Sự kiện", hint: "Nhãn SC, AR, Spring, SOS..." },
    { id: "levels", label: "Mức giá", short: "Mức giá", hint: "Biên trên, biên dưới TR; mức xác nhận, vô hiệu; mục tiêu P&F" },
    { id: "ema", label: `EMA ${periods[0]}/${periods[1]}`, short: "EMA", hint: "Đường EMA và điểm cắt nhau, chỉ để tham khảo" },
    { id: "volume", label: "Khối lượng", short: "KL", hint: "Pane khối lượng và đường trung bình 20 phiên" },
    { id: "vsa", label: "Nhãn khối lượng VSA", short: "VSA", hint: "Chấm trên cột khối lượng: Hấp thụ cung, Cạn cung, Bán cao trào...; rê chuột để đọc" },
  ];
}

/** Lớp hiển thị dạng một khối nút liền (như mockup): nhãn chữ ngắn, mục đang bật nổi lên. */
/** Hàng lớp gọn (10/12/2026): chỉ hiện lớp bật mặc định (TR, Sự kiện, KL, VSA) và lớp người dùng đang bật thêm; lớp còn lại
 *  (Pha, Mức giá, EMA) nằm trong menu nút "+" ở cuối, bấm để bật thì lớp hiện lên hàng, tắt thì về lại menu. */
function LayerPills({ layers, periods, onToggle }: { layers: Layers; periods: [number, number]; onToggle: (id: LayerId) => void }) {
  const all = layerList(periods);
  const shown = all.filter((l) => DEFAULT_LAYERS[l.id] || layers[l.id]);
  const more = all.filter((l) => !DEFAULT_LAYERS[l.id] && !layers[l.id]);
  const row = useRef<HTMLDivElement>(null);
  const edges = useScrollEdges(row, shown.length);
  // Hàng lớp là phần duy nhất được co (21/12/2026): màn 320–375px có thêm nút Trực tiếp thì hàng cuộn ngang, có dải mờ
  // và mũi tên ở mép, thay vì tràn đè lên nút lọc sự kiện, Trực tiếp, Công cụ
  return (
    <div className="flex min-w-0 max-w-full items-center gap-1">
      <div className="relative min-w-0 overflow-hidden rounded-lg border border-line-strong bg-sunken">
      <div ref={row} role="group" aria-label="Lớp hiển thị trên biểu đồ" className="flex min-w-0 gap-0.5 overflow-x-auto p-0.5 [scrollbar-width:none]">
        {shown.map((l) => {
          const on = layers[l.id];
          const off = l.id === "vsa" && !layers.volume;
          return (
            <button
              key={l.id}
              type="button"
              aria-pressed={on}
              aria-label={l.label}
              disabled={off}
              title={off ? "Bật lớp Khối lượng trước" : l.hint}
              onClick={() => onToggle(l.id)}
              className={cx(TOOL_SEG, "disabled:cursor-not-allowed disabled:opacity-40", on ? "bg-raised text-fg shadow-sm" : "text-muted hover:text-fg-2")}
            >
              {/* Chỉ chữ như mockup; ký hiệu màu của từng lớp nằm ở Chú giải */}
              {l.short}
            </button>
          );
        })}
      </div>
      <ScrollEdges target={row} edges={edges} bg="sunken" label="lớp biểu đồ" />
      </div>
      {/* Điện thoại: lớp đang ẩn nằm trong menu Công cụ để hàng công cụ vừa một hàng */}
      {more.length > 0 && <div className="hidden sm:block"><MoreLayers items={more} onPick={onToggle} /></div>}
    </div>
  );
}

/** Nút "+" mở danh sách lớp đang ẩn; chọn một lớp thì bật lớp đó và đóng menu. */
function MoreLayers({ items, onPick }: { items: ReturnType<typeof layerList>; onPick: (id: LayerId) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);
  return (
    <div ref={box} className="relative flex-none">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-label="Thêm lớp hiển thị"
        title={`Thêm lớp: ${items.map((l) => l.short).join(", ")}`}
        onClick={() => setOpen((v) => !v)}
        className={cx(ICON_BTN, open && ICON_BTN_ON)}
      >
        <Plus aria-hidden="true" className="size-3.5" strokeWidth={2.25} />
      </button>
      {open && (
        <div id={id} role="group" aria-label="Lớp đang ẩn" className="absolute top-11 left-0 z-30 flex w-60 flex-col gap-0.5 rounded-lg border border-line-strong bg-raised p-1 shadow-lg wide:top-9">
          {items.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => { onPick(l.id); setOpen(false); }}
              className="flex cursor-pointer flex-col items-start gap-0.5 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-surface"
            >
              <span className="text-xs font-semibold text-fg">{l.label}</span>
              <span className="text-[11px] leading-snug text-muted">{l.hint}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const LEGEND_ROW = "grid grid-cols-[2rem_minmax(0,1fr)] items-center gap-2 [&>:first-child]:justify-self-center";

/** Giải thích ký hiệu hình học, mở từ mục Chú giải ký hiệu trong menu Công cụ (⋯) của hàng công cụ biểu đồ. */
function LegendList({ periods, live }: { periods: [number, number]; live: boolean }) {
  return (
        <>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            <li className={LEGEND_ROW}>
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><polygon points="5 0 10 10 0 10" className="fill-fg-2" /></svg>
              Tam giác đặc: sự kiện đã xác nhận; tam giác nhỏ: sự kiện phụ, cấu trúc trước
            </li>
            <li className={LEGEND_ROW}>
              <span aria-hidden="true" className="flex gap-0.5"><span className="size-1.5 rounded-full bg-evt-climax" /><span className="size-1.5 rounded-full bg-evt-reaction" /><span className="size-1.5 rounded-full bg-pos" /><span className="size-1.5 rounded-full bg-neg" /><span className="size-1.5 rounded-full bg-event" /></span>
              Màu sự kiện: cao trào, phản ứng, phía cầu, phía cung, Test
            </li>
            <li className={LEGEND_ROW}>
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><polygon points="5 1 9.5 9.5 0.5 9.5" className="fill-none stroke-event" /></svg>
              Tam giác rỗng, tên có &quot;?&quot;: tiềm năng
            </li>
            <li className={LEGEND_ROW}><span className="font-mono text-[11px] text-event line-through opacity-50">SC</span>Mờ, gạch ngang: bị bác bỏ</li>
            <li className={LEGEND_ROW}><span className="h-2.5 w-3 border border-event bg-event/20" />Trading range của cấu trúc Accumulation</li>
            <li className={LEGEND_ROW}><span className="h-2.5 w-3 border border-pos bg-pos/20" />Re-accumulation, hoặc range chưa rõ cấu trúc</li>
            <li className={LEGEND_ROW}><span className="h-2.5 w-3 border border-neg bg-neg/20" />Distribution, Re-distribution; viền đậm là range hiện tại</li>
            <li className={LEGEND_ROW}>
              <span aria-hidden="true" className="flex">
                <span className="h-2.5 w-1 bg-phase-a/50" /><span className="h-2.5 w-1 bg-phase-b/50" /><span className="h-2.5 w-1 bg-phase-c/50" />
                <span className="h-2.5 w-1 bg-phase-d/50" /><span className="h-2.5 w-1 bg-phase-e/50" /><span className="h-2.5 w-1 bg-phase-invalid/50" />
                <span className="h-2.5 w-1 bg-phase-potential/50" />
              </span>
              Dải nền pha A–E, vô hiệu, chờ xác nhận
            </li>
            <li className={LEGEND_ROW}>
              <span aria-hidden="true" className="flex"><span className="h-2.5 w-1.5 bg-pos/60" /><span className="h-2.5 w-1.5 bg-event-dim" /><span className="h-2.5 w-1.5 bg-neg/60" /></span>
              Dải giai đoạn ở đáy: tăng, đi ngang, giảm
            </li>
            <li className={LEGEND_ROW}><span className="w-3.5 border-t-2 border-dashed border-fg-2" />Nét đứt xám: biên trên / biên dưới TR</li>
            <li className={LEGEND_ROW}><span aria-hidden="true" className="flex flex-col gap-0.5"><span className="w-3.5 border-t-2 border-dotted border-pos" /><span className="w-3.5 border-t-2 border-dotted border-neg" /></span>Chấm: mức xác nhận (kháng cự) / vô hiệu (hỗ trợ)</li>
            <li className={LEGEND_ROW}><span className="w-3.5 border-t-2 border-dotted border-event" />Chấm thưa vàng: mục tiêu P&amp;F</li>
            <li className={LEGEND_ROW}><span className="w-3.5 border-t border-fg" />Nét liền mảnh: giá đóng cửa cuối</li>
            <li className={LEGEND_ROW}><span aria-hidden="true" className="flex flex-col gap-0.5"><span className="w-3.5 border-t-2 border-ema-fast" /><span className="w-3.5 border-t-2 border-ema-slow" /></span>EMA{periods[0]} (xanh) / EMA{periods[1]} (tím), chỉ để tham khảo</li>
            <li className={LEGEND_ROW}><span aria-hidden="true" className="flex gap-0.5"><span className="size-1.5 rounded-full bg-pos" /><span className="size-1.5 rounded-full bg-neg" /></span>EMA cắt lên / cắt xuống</li>
            <li className={LEGEND_ROW}><span aria-hidden="true" className="flex gap-0.5"><span className="h-2.5 w-1 bg-pos-dim" /><span className="h-2.5 w-1 bg-neg-dim" /><span className="h-2.5 w-1 bg-neg" /><span className="h-2.5 w-1 bg-pos" /></span>Khối lượng: phiên tăng xanh nhạt, phiên giảm đỏ nhạt; SC đỏ, SOS xanh</li>
            <li className={LEGEND_ROW}><span aria-hidden="true" className="flex gap-0.5"><span className="size-2 rounded-full bg-pos" /><span className="size-2 rounded-full bg-neg" /><span className="size-2 rounded-full bg-event" /></span>Chấm VSA trên cột khối lượng: xanh phía cầu (Hấp thụ cung, Cạn cung), đỏ phía cung (Bán cao trào, Áp lực bán, Cạn cầu), cam cần chú ý; rê chuột để đọc</li>
            {live && <li className={LEGEND_ROW}><span aria-hidden="true" className="h-2.5 w-2 border border-live" />{LIVE_NOTE}</li>}
          </ul>
          <p className="m-0 border-t border-line pt-2.5 text-muted">Cuộn chuột để zoom · kéo để xem ngày cũ · kéo trục giá để co giãn · phím mũi tên xem từng nến</p>
        </>
  );
}

const MENU_ITEM = "flex h-10 w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-left text-xs font-medium text-fg-2 transition-colors hover:bg-surface hover:text-fg disabled:cursor-not-allowed disabled:opacity-40 wide:h-8";
const MENU_HEAD = "px-2.5 pt-1.5 pb-1 text-[10px] font-semibold tracking-[0.06em] text-muted uppercase";

/** Menu Công cụ (⋯) ở góc phải hàng công cụ biểu đồ (21/12/2026): gom công cụ phụ để hàng công cụ luôn một hàng: phóng
 *  to, thu nhỏ, biểu đồ sạch, chú giải; ở điện thoại thêm khoảng thời gian và các lớp đang ẩn (màn rộng nằm trên hàng). */
function ToolsMenu({ preset, onPreset, hiddenLayers, onLayer, clean, onClean, onZoom, periods, live }: {
  preset: PresetId | null; onPreset: (id: PresetId) => void;
  hiddenLayers: ReturnType<typeof layerList>; onLayer: (id: LayerId) => void;
  clean: boolean; onClean: () => void; onZoom: (factor: number) => void;
  periods: [number, number]; live: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [legend, setLegend] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const close = () => { setOpen(false); setLegend(false); };
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape") close(); };
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) close(); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);
  const pick = (f: () => void) => () => { f(); setOpen(false); setLegend(false); };
  return (
    <div ref={box} className="relative flex-none">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-label="Công cụ biểu đồ"
        title="Công cụ biểu đồ: phóng to, thu nhỏ, biểu đồ sạch, chú giải"
        onClick={() => { setOpen((v) => !v); setLegend(false); }}
        className={cx(ICON_BTN, (open || clean) && ICON_BTN_ON)}
      >
        <MoreHorizontal aria-hidden="true" className="size-4" strokeWidth={2} />
      </button>
      {open && (
        <div id={id} role={legend ? "dialog" : "group"} aria-label={legend ? "Chú giải biểu đồ" : "Công cụ biểu đồ"} className="absolute top-11 right-0 z-30 flex max-h-[min(70vh,560px)] w-72 max-w-[calc(100vw-2rem)] flex-col gap-0.5 overflow-y-auto overscroll-contain rounded-lg border border-line-strong bg-raised p-1 text-xs shadow-lg wide:top-9">
          {legend ? (
            <div className="flex flex-col gap-3 p-2.5 text-fg-2">
              <button type="button" onClick={() => setLegend(false)} className="-m-1 inline-flex h-9 cursor-pointer items-center gap-1 self-start rounded-md px-1 text-xs font-medium text-muted hover:text-fg wide:h-7">
                <ChevronLeft aria-hidden="true" className="size-3.5" strokeWidth={2} />
                Công cụ
              </button>
              <LegendList periods={periods} live={live} />
            </div>
          ) : (
            <>
              <div className="sm:hidden">
                <p className={cx("m-0", MENU_HEAD)}>Khoảng thời gian</p>
                <div role="group" aria-label="Khoảng thời gian hiển thị" className="grid grid-cols-3 gap-1 px-1.5 pb-1.5">
                  {PRESETS.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      aria-pressed={preset === o.id}
                      onClick={pick(() => onPreset(o.id))}
                      className={cx("h-10 cursor-pointer rounded-md border text-xs font-medium transition-colors", preset === o.id ? "border-pos/60 bg-pos-soft text-pos" : "border-line text-fg-2 hover:text-fg")}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
                {hiddenLayers.length > 0 && (
                  <>
                    <p className={cx("m-0 border-t border-line", MENU_HEAD)}>Thêm lớp</p>
                    {hiddenLayers.map((l) => (
                      <button key={l.id} type="button" onClick={pick(() => onLayer(l.id))} className={MENU_ITEM}>
                        <Plus aria-hidden="true" className="size-3.5 text-muted" strokeWidth={2} />
                        {l.label}
                      </button>
                    ))}
                  </>
                )}
                <div className="my-0.5 border-t border-line" />
              </div>
              <div className="grid grid-cols-2 gap-1">
                <button type="button" onClick={() => onZoom(1 / ZOOM_STEP)} className={MENU_ITEM}><ZoomIn aria-hidden="true" className="size-3.5" strokeWidth={2} />Phóng to</button>
                <button type="button" onClick={() => onZoom(ZOOM_STEP)} className={MENU_ITEM}><ZoomOut aria-hidden="true" className="size-3.5" strokeWidth={2} />Thu nhỏ</button>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={clean}
                onClick={pick(onClean)}
                title={clean ? "Bật lại các lớp phân tích như trước" : "Ẩn mọi lớp phân tích, chỉ còn nến và khối lượng"}
                className={MENU_ITEM}
              >
                <Eraser aria-hidden="true" className="size-3.5" strokeWidth={2} />
                Biểu đồ sạch
                <span aria-hidden="true" className={cx("relative ml-auto h-4 w-7 flex-none rounded-full transition-colors", clean ? "bg-pos" : "bg-line-strong")}>
                  <span className={cx("absolute top-0.5 size-3 rounded-full bg-fg transition-[left]", clean ? "left-3.5" : "left-0.5")} />
                </span>
              </button>
              <button type="button" onClick={() => setLegend(true)} className={MENU_ITEM}>
                <HelpCircle aria-hidden="true" className="size-3.5" strokeWidth={2} />
                Chú giải ký hiệu
                <ChevronRight aria-hidden="true" className="ml-auto size-3.5 text-muted" strokeWidth={2} />
              </button>
              <p className="m-0 border-t border-line px-2.5 pt-1.5 pb-1 text-[11px] leading-snug text-muted">Phím + / − phóng to, thu nhỏ; mũi tên trái phải xem từng nến</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// Nút trong hàng công cụ biểu đồ: cao 40px trên màn chạm, 28px trên màn rộng cho hàng công cụ gọn như mockup
const TOOL_SEG = "flex h-9 flex-none cursor-pointer items-center justify-center rounded-md px-2 text-xs font-medium whitespace-nowrap transition-colors wide:h-7 wide:px-2";
const ICON_BTN = "grid size-10 flex-none cursor-pointer place-items-center rounded-lg border border-line-strong bg-surface text-sm text-fg-2 transition-colors hover:border-muted hover:text-fg wide:size-8";
const ICON_BTN_ON = "border-pos/60 bg-pos-soft text-pos hover:text-pos";

/** Lọc từng loại sự kiện trên biểu đồ (SC, AR, Spring...). Chỉ liệt kê loại có trên biểu đồ, kèm số lần. */
function EventFilter({ events, hidden, disabled, onChange, rejected, onRejected }: {
  events: Analysis["chart_events"]; hidden: string[]; disabled: boolean; onChange: (kinds: string[]) => void;
  rejected: boolean; onRejected: () => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);
  const counts = new Map<string, number>();
  for (const e of [...events].sort((a, b) => a.i - b.i)) counts.set(baseKind(e.kind), (counts.get(baseKind(e.kind)) ?? 0) + 1);
  if (counts.size === 0) return null;
  const shown = counts.size - hidden.filter((k) => counts.has(k)).length;
  const toggle = (k: string) => onChange(hidden.includes(k) ? hidden.filter((x) => x !== k) : [...hidden, k]);
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        disabled={disabled}
        title={disabled ? "Bật lớp Sự kiện Wyckoff trước" : "Chọn loại sự kiện hiện trên biểu đồ"}
        onClick={() => setOpen((v) => !v)}
        aria-label={`Loại sự kiện: hiện ${shown}/${counts.size}`}
        className="inline-flex h-10 flex-none cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-2 text-xs font-medium whitespace-nowrap text-fg-2 transition-colors hover:border-muted hover:text-fg disabled:cursor-not-allowed disabled:opacity-40 max-[400px]:px-1.5 wide:h-8"
      >
        {/* Màn dưới 400px bỏ biểu tượng, chỉ giữ số đếm để hàng công cụ không tràn */}
        <ListFilter aria-hidden="true" className="size-3.5 max-[400px]:hidden" strokeWidth={2} />
        <span className="font-mono text-muted tabular-nums">{shown}/{counts.size}</span>
      </button>
      {open && (
        <div id={id} role="group" aria-label="Loại sự kiện hiện trên biểu đồ" className="absolute top-11 left-0 z-30 flex w-60 flex-col gap-1 rounded-lg border border-line-strong bg-raised p-2 shadow-lg wide:top-9">
          <div className="flex items-center justify-between px-1.5 pb-1 text-xs text-muted">
            <span>Hiện trên biểu đồ</span>
            <button type="button" onClick={() => onChange(hidden.length ? [] : [...counts.keys()])} className="cursor-pointer text-fg-2 hover:text-fg">
              {hidden.length ? "Hiện tất cả" : "Ẩn tất cả"}
            </button>
          </div>
          {[...counts.entries()].map(([k, n]) => (
            <label key={k} className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md px-1.5 hover:bg-surface">
              <input type="checkbox" checked={!hidden.includes(k)} onChange={() => toggle(k)} className="size-4 accent-pos" />
              <KindBadge kind={k} />
              <span className="ml-auto font-mono text-xs text-muted tabular-nums">{n}</span>
            </label>
          ))}
          {/* Lớp "Sự kiện bị bác bỏ" (trước là nút riêng trên hàng công cụ) */}
          <label title="Nhãn đã bị dữ liệu về sau bác bỏ, vẽ mờ và gạch ngang" className="mt-1 flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md border-t border-line px-1.5 pt-1 hover:bg-surface">
            <input type="checkbox" checked={rejected} onChange={onRejected} className="size-4 accent-pos" />
            <span className="text-xs text-fg-2">Hiện cả sự kiện bị bác bỏ</span>
          </label>
        </div>
      )}
    </div>
  );
}

/** Khoảng thời gian hiển thị dạng menu xổ (Mặc định, 3T... Tất cả) để hàng công cụ biểu đồ vừa một hàng. */
function PresetMenu({ preset, onSelect }: { preset: PresetId | null; onSelect: (id: PresetId) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);
  const current = PRESETS.find((o) => o.id === preset);
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-label={`Khoảng thời gian hiển thị: ${current?.label ?? "tùy chỉnh"}`}
        title="Khoảng thời gian hiển thị"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-10 min-w-24 flex-none cursor-pointer items-center justify-between gap-1.5 rounded-lg border border-line-strong bg-surface px-2.5 text-xs font-medium whitespace-nowrap text-fg-2 transition-colors hover:border-muted hover:text-fg wide:h-8"
      >
        {current?.label ?? "Tùy chỉnh"}
        <ChevronDown aria-hidden="true" className="size-3.5 text-muted" strokeWidth={2} />
      </button>
      {open && (
        <div id={id} role="group" aria-label="Khoảng thời gian hiển thị" className="absolute top-11 right-0 z-30 flex w-36 flex-col gap-0.5 rounded-lg border border-line-strong bg-raised p-1 shadow-lg wide:top-9">
          {PRESETS.map((o) => (
            <button
              key={o.id}
              type="button"
              aria-pressed={preset === o.id}
              onClick={() => { onSelect(o.id); setOpen(false); }}
              className={cx("flex h-9 cursor-pointer items-center rounded-md px-2.5 text-left text-xs transition-colors wide:h-8", preset === o.id ? "bg-surface font-semibold text-fg" : "text-fg-2 hover:bg-surface hover:text-fg")}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Nến của một ngày: khớp đúng ngày, không thì nến cuối cùng trước ngày đó (khung tuần); -1 nếu ngoài dữ liệu. */
function barIndexOf(d: Analysis, iso: string): number {
  let lo = 0;
  let hi = d.bars.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (d.bars[mid].t <= iso) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found;
}

/** Tô sáng sự kiện đang rê chuột / ghim ở danh sách. Tách thành thành phần riêng (không vẽ gì) để rê qua các nhãn sự kiện
 *  không vẽ lại cả thẻ biểu đồ. */
function FocusSync({ d, chartRef, specRef }: { d: Analysis; chartRef: RefObject<PriceChartHandle | null>; specRef: RefObject<FocusSpec | null> }) {
  const target = useChartActive();
  const index = target ? barIndexOf(d, target.date) : -1;
  useEffect(() => {
    specRef.current = target && index >= 0 ? { i: index, label: `${target.kind} · ${fmtDateShort(target.date, "full")}` } : null;
    if (chartRef.current) setFocus(chartRef.current, specRef.current);
  }, [chartRef, specRef, target, index]);
  return null;
}

/** `footer`: phần chân thẻ biểu đồ (Nhật ký sự kiện), nằm trong thẻ để hai cột bên cao bằng thẻ. */
export function PriceChart({ data: d, footer }: { data: Analysis; footer?: ReactNode }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<PriceChartHandle | null>(null);
  const focusSpecRef = useRef<FocusSpec | null>(null);   // phiên đang tô sáng, có thể đặt trước khi biểu đồ dựng xong
  const viewRef = useRef<Span | null>(null);       // khung nhìn hiện tại, giữ lại khi dữ liệu được làm mới
  const shownRef = useRef("");                     // mã-khung đang vẽ: đổi mã thì bỏ khung nhìn của mã cũ
  const presetRef = useRef<PresetId | null>("default");
  const expectedRef = useRef<Span | null>(null);   // khung nhìn của nút đang chọn; người dùng zoom / kéo -> bỏ chọn
  const gestureRef = useRef(false);                // đã có thao tác trên biểu đồ (phân biệt với đổi kích thước)
  const cursorRef = useRef<number | null>(null);   // con trỏ điều khiển bằng bàn phím
  const [hover] = useState(createHoverStore);        // nến dưới con trỏ, chỉ ChartHover nghe
  const [hiddenKinds, setHiddenKinds] = useState<string[]>([]);   // loại sự kiện đang tắt (lọc từng loại)
  const theme = useTheme();   // đổi giao diện (#73): áp màu mới lên biểu đồ đang có
  const [preset, setPreset] = useState<PresetId | null>("default");
  const [layers, setLayers] = useState<Layers>(DEFAULT_LAYERS);
  const focus = useChartFocus();
  useEffect(() => {
    presetRef.current = preset;
  }, [preset]);
  const layersBeforeClean = useRef<Layers>(DEFAULT_LAYERS);
  const realtime = useRealtime(d.symbol, d.timeframe);
  const live = placeLive(d, realtime.data);
  const n = d.bars.length;
  const count = n + (live && live.index === n ? 1 : 0);
  const openDetail = focus?.openDetail;
  // Các hàm nghe của biểu đồ gắn một lần lúc dựng, đọc dữ liệu và lựa chọn mới nhất qua ref
  const latest = useRef({ d, count, layers, hiddenKinds, openDetail });
  useEffect(() => {
    latest.current = { d, count, layers, hiddenKinds, openDetail };
  }, [d, count, layers, hiddenKinds, openDetail]);

  // Vòng đời: dựng biểu đồ đúng một lần, gỡ khi rời trang. Không thêm dependency vào effect này; đổi mã, lớp vẽ, giao diện,
  // tab hay con trỏ chỉ đi qua các effect cập nhật bên dưới (priceChartEngine).
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const c = createPriceChart(box);
    const { chart } = c;
    c.focusSpec = focusSpecRef.current;
    chartRef.current = c;

    chart.timeScale().subscribeVisibleLogicalRangeChange((r) => {
      if (!r) return;
      viewRef.current = { from: r.from, to: r.to };
      if (gestureRef.current && expectedRef.current) {
        expectedRef.current = null;
        setPreset(null);
      }
    });

    chart.subscribeCrosshairMove((param) => {
      if (param.sourceEvent) {
        cursorRef.current = null; // chuột / chạm thật giành lại con trỏ từ bàn phím
      } else if (cursorRef.current !== null) {
        return;
      }
      const i = param.point && param.logical !== undefined ? Math.round(param.logical) : null;
      const ok = i !== null && i >= 0 && i < latest.current.count;
      hover.set(ok && param.point ? { index: i, tip: { x: param.point.x, w: box.clientWidth, h: box.clientHeight } } : null);
    });

    // Bấm vào nến có sự kiện (đang hiện trên biểu đồ) thì mở bảng Chi tiết sự kiện cạnh biểu đồ
    chart.subscribeClick((param) => {
      const { d: cur, layers: on, hiddenKinds: hidden, openDetail: open } = latest.current;
      if (!on.events || param.logical === undefined) return;
      // Dung sai ±2 nến quanh điểm bấm để chạm được marker nhỏ; ưu tiên nến gần nhất
      const at = Math.round(param.logical);
      for (const k of [0, -1, 1, -2, 2]) {
        const bar = cur.bars[at + k];
        const hit = bar && cur.events.find((e) => e.date === bar.t && (on.rejected || e.status !== "rejected") && !hidden.includes(baseKind(e.kind)));
        if (hit) {
          open?.({ id: hit.id, kind: hit.kind, date: hit.date });
          return;
        }
      }
    });

    const ro = new ResizeObserver(() => resizeChart(c, expectedRef.current));
    ro.observe(box);
    const unwatch = watchCanvas(c);
    const markGesture = () => {
      gestureRef.current = true;
    };
    const gestures = ["wheel", "pointerdown", "touchstart"] as const;
    for (const g of gestures) box.addEventListener(g, markGesture, { capture: true, passive: true });
    let alive = true;
    document.fonts?.ready.then(() => {
      if (alive) chart.applyOptions({ layout: { fontFamily: getComputedStyle(box).fontFamily } }); // vẽ lại sau khi font tự host đã tải
    });

    return () => {
      alive = false;
      for (const g of gestures) box.removeEventListener(g, markGesture, { capture: true });
      ro.disconnect();
      unwatch();
      chartRef.current = null;
      chart.remove();
    };
  }, [hover]);

  // Dữ liệu và màu: thay nến trên biểu đồ đang có. Đổi mã / khung thì khung nhìn theo nút đang chọn, trục giá tự co lại;
  // cùng mã (phân tích lại, đổi giao diện) thì giữ khung nhìn.
  useEffect(() => {
    const c = chartRef.current;
    if (!c) return;
    const shownKey = `${d.symbol}-${d.timeframe}`;
    if (shownRef.current !== shownKey) {
      shownRef.current = shownKey;
      viewRef.current = null;
      gestureRef.current = false;
      cursorRef.current = null;
      hover.set(null);
      resetPriceScale(c);
    }
    const span = viewRef.current ?? presetSpan(presetRef.current ?? "default", d);
    if (!viewRef.current) expectedRef.current = span;
    applyData(c, d);
    c.chart.timeScale().setVisibleLogicalRange(span);
    // Trục giá của mã mới có thể rộng khác: đặt lại khung nhìn của nút đang chọn sau lần vẽ đầu
    const settle = requestAnimationFrame(() => {
      if (expectedRef.current) c.chart.timeScale().setVisibleLogicalRange(expectedRef.current);
    });
    return () => cancelAnimationFrame(settle);
  }, [d, theme, hover]);

  useEffect(() => {
    const c = chartRef.current;
    if (c) applyVolume(c, d, { volume: layers.volume, vsa: layers.vsa }, expectedRef.current ?? viewRef.current);
  }, [d, theme, layers.volume, layers.vsa]);

  useEffect(() => {
    const c = chartRef.current;
    if (c) applyOverlays(c, d, layers, hiddenKinds);
  }, [d, theme, layers, hiddenKinds]);

  // Nến realtime vẽ đè lên dữ liệu đã đóng, không có nhãn sự kiện hay pha; tắt thì trả lại dữ liệu gốc.
  // Chạy sau các effect trên nên thay dữ liệu, bật lại pane khối lượng vẫn vẽ lại nến này.
  const lb = live?.bar;
  useEffect(() => {
    const c = chartRef.current;
    if (!c) return;
    if (!live || !lb) {
      if (c.applied) {
        c.candles.setData(c.base.candles);
        c.volume?.setData(c.base.volume);
        c.applied = false;
      }
      return;
    }
    const time = live.time as Time;
    c.candles.update({ time, open: lb.o, high: lb.h, low: lb.l, close: lb.c, color: c.hollow, borderColor: c.liveColor, wickColor: c.liveColor });
    c.volume?.update({ time, value: lb.v, color: c.liveColor });
    c.applied = true;
  }, [live?.time, lb?.o, lb?.h, lb?.l, lb?.c, lb?.v, d, layers.volume, theme]); // eslint-disable-line react-hooks/exhaustive-deps

  // Bấm (ghim) một sự kiện: phiên nằm ngoài khung nhìn thì cuộn biểu đồ cho phiên đó vào giữa; biểu đồ khuất thì cuộn trang tới
  const scrollSeq = focus?.scrollSeq ?? 0;
  const pinned = focus?.pinned ?? null;
  useEffect(() => {
    if (!scrollSeq || !pinned) return;
    const i = barIndexOf(d, pinned.date);
    const c = chartRef.current;
    if (i < 0 || !c) return;
    const r = c.chart.timeScale().getVisibleLogicalRange();
    if (r && (i < r.from + 2 || i > r.to - RIGHT_GAP)) {
      const half = (r.to - r.from) / 2;
      expectedRef.current = null;
      setPreset(null);
      c.chart.timeScale().setVisibleLogicalRange({ from: Math.max(i - half, 0), to: i + half });
    }
    const box = boxRef.current?.getBoundingClientRect();
    if (box && (box.bottom < 0 || box.top > window.innerHeight)) boxRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [scrollSeq]); // eslint-disable-line react-hooks/exhaustive-deps

  function applySpan(span: Span) {
    chartRef.current?.chart.timeScale().setVisibleLogicalRange(span);
  }

  /** Đổi khung nhìn bằng nút +/− hoặc bàn phím: không còn khớp nút khoảng thời gian nào. */
  function applyManualSpan(span: Span) {
    expectedRef.current = null;
    setPreset(null);
    applySpan(span);
  }

  function selectPreset(id: PresetId) {
    const span = presetSpan(id, d);
    gestureRef.current = false;
    expectedRef.current = span;
    setPreset(id);
    applySpan(span);
  }

  function zoom(factor: number) {
    const r = chartRef.current?.chart.timeScale().getVisibleLogicalRange();
    if (!r) return;
    const width = Math.max((r.to - r.from) * factor, MIN_VISIBLE_BARS);
    // Giữ mép phải (nến mới nhất), như khi đọc biểu đồ từ hiện tại về quá khứ
    applyManualSpan({ from: Math.max(r.to - width, 0), to: r.to });
  }

  function moveCursor(i: number) {
    const c = chartRef.current;
    if (!c) return;
    const onLive = live != null && i === live.index;
    const close = onLive ? live.bar.c : d.bars[i].c;
    const time = onLive ? live.time : d.bars[i].t;
    cursorRef.current = i;
    const x = c.chart.timeScale().logicalToCoordinate(i as Logical);
    hover.set({ index: i, tip: x === null ? null : { x, w: c.box.clientWidth, h: c.box.clientHeight } });
    c.chart.setCrosshairPosition(close, time as Time, c.candles);
    const r = c.chart.timeScale().getVisibleLogicalRange();
    if (r && (i < r.from || i > r.to)) {
      const shift = i < r.from ? i - r.from - 1 : i - r.to + 1;
      applyManualSpan({ from: r.from + shift, to: r.to + shift });
    }
  }

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const cur = cursorRef.current ?? count - 1;
    const moves: Record<string, number> = { ArrowLeft: cur - 1, ArrowRight: cur + 1, Home: 0, End: count - 1, PageUp: cur - 20, PageDown: cur + 20 };
    if (e.key === "Escape") {
      cursorRef.current = null;
      hover.set(null);
      chartRef.current?.chart.clearCrosshairPosition();
    } else if (e.key === "+" || e.key === "=") {
      zoom(1 / ZOOM_STEP);
    } else if (e.key === "-") {
      zoom(ZOOM_STEP);
    } else if (e.key in moves) {
      e.preventDefault();
      moveCursor(Math.min(count - 1, Math.max(0, moves[e.key])));
    }
  }

  function toggleLayer(id: LayerId) {
    setLayers((v) => ({ ...v, [id]: !v[id] }));
  }

  function toggleClean() {
    if (isClean(layers)) {
      setLayers(isClean(layersBeforeClean.current) ? DEFAULT_LAYERS : layersBeforeClean.current);
    } else {
      layersBeforeClean.current = layers;
      setLayers(CLEAN_LAYERS);
    }
  }

  const p = d.phase;
  const label = [
    `Biểu đồ nến ${d.symbol}, ${n} nến khung ${d.timeframe === "1W" ? "tuần" : "ngày"}`,
    p.title,
    p.support != null && p.resistance != null ? `hỗ trợ ${fmtPrice(p.support)}, kháng cự ${fmtPrice(p.resistance)}` : null,
    "Phím mũi tên trái phải để xem từng nến, phím cộng trừ để phóng to thu nhỏ",
  ].filter(Boolean).join(". ");

  return (
    // Điện thoại: thẻ tràn gần sát mép màn hình, lề trong 6px để vùng nến rộng nhất có thể (giữ viền thẻ)
    <Card labelledBy="chart-h" className="gap-2 px-1.5 py-2 max-sm:-mx-2.5 sm:p-3.5 wide:gap-2 wide:px-3 wide:pt-2.5 wide:pb-3">
      <SetQuote quote={headerQuote(d, realtime.on ? realtime.data : null, realtime.stale)} />
      <h2 id="chart-h" className="sr-only">Biểu đồ giá &amp; khối lượng</h2>

      {/* Hàng công cụ một hàng (21/12/2026, kiểu TradingView): trái là lớp hiển thị, lọc sự kiện, khoảng thời gian; phải là
          Trực tiếp, menu Công cụ (phóng to, thu nhỏ, biểu đồ sạch, chú giải), Mở rộng. OHLCV nổi ở góc trái vùng vẽ */}
      <div className="flex flex-nowrap items-center gap-1.5 px-1 sm:px-0">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <LayerPills layers={layers} periods={d.ema_periods} onToggle={toggleLayer} />
          <EventFilter
            events={d.chart_events}
            hidden={hiddenKinds}
            disabled={!layers.events}
            onChange={setHiddenKinds}
            rejected={layers.rejected}
            onRejected={() => setLayers((v) => ({ ...v, rejected: !v.rejected }))}
          />
          <div className="hidden sm:block"><PresetMenu preset={preset} onSelect={selectPreset} /></div>
        </div>
        {realtime.enabled && (
          <button
            type="button"
            aria-pressed={realtime.on}
            aria-label="Giá trực tiếp"
            title={`${realtime.on ? "Tắt" : "Bật"} giá trực tiếp. ${LIVE_NOTE}`}
            onClick={realtime.toggle}
            className={cx("inline-flex h-10 flex-none cursor-pointer items-center gap-1.5 rounded-lg border bg-surface px-2.5 max-[400px]:px-2 text-xs font-medium transition-colors wide:h-8 wide:px-2", realtime.on ? "border-live/60 text-live" : "border-line-strong text-fg-2 hover:border-muted hover:text-fg")}
          >
            <Radio aria-hidden="true" className="size-3.5" strokeWidth={2} />
            <span className="hidden sm:inline">Trực tiếp</span>
          </button>
        )}
        <ToolsMenu
          preset={preset}
          onPreset={selectPreset}
          hiddenLayers={layerList(d.ema_periods).filter((l) => !DEFAULT_LAYERS[l.id] && !layers[l.id])}
          onLayer={toggleLayer}
          clean={isClean(layers)}
          onClean={toggleClean}
          onZoom={zoom}
          periods={d.ema_periods}
          live={live != null}
        />
        {focus && (
          <button
            type="button"
            aria-pressed={focus.expanded}
            aria-label={focus.expanded ? "Thu gọn biểu đồ" : "Mở rộng biểu đồ"}
            onClick={() => focus.setExpanded(!focus.expanded)}
            title={focus.expanded ? "Hiện lại Watchlist và cột Chẩn đoán" : "Thu gọn Watchlist và cột Chẩn đoán, biểu đồ dùng hết chiều rộng"}
            className={cx(ICON_BTN, "hidden wide:grid", focus.expanded && ICON_BTN_ON)}
          >
            {focus.expanded ? <Minimize2 aria-hidden="true" className="size-3.5" strokeWidth={2} /> : <Maximize2 aria-hidden="true" className="size-3.5" strokeWidth={2} />}
          </button>
        )}
      </div>

      <div className="relative">
        <div
          ref={boxRef}
          tabIndex={0}
          role="img"
          aria-label={label}
          onKeyDown={onKey}
          onBlur={() => {
            cursorRef.current = null;
            hover.set(null);
            chartRef.current?.chart.clearCrosshairPosition();
          }}
          data-chart-box
          className="relative h-[clamp(320px,calc(100svh-290px),480px)] w-full overflow-hidden rounded-lg font-mono sm:max-wide:h-[clamp(420px,calc(100svh-300px),560px)] wide:h-[var(--chart-h,620px)]"
        />
        <ChartHover store={hover} d={d} live={live} layers={layers} hiddenKinds={hiddenKinds} />
        <FocusSync d={d} chartRef={chartRef} specRef={focusSpecRef} />
      </div>
      {footer}
    </Card>
  );
}
