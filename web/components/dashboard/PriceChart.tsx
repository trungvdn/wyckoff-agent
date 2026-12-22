"use client";

// Biểu đồ nến + khối lượng tương tác (TradingView Lightweight Charts): zoom, kéo, co giãn trục.
// Toàn bộ lịch sử nằm trong `bars`; khung nhìn mặc định bắt đầu từ `view_from`.
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
  type CandlestickData,
  type HistogramData,
  type IChartApi,
  type ISeriesApi,
  type Logical,
  type Time,
} from "lightweight-charts";
import { ChevronDown, ChevronLeft, ChevronRight, Eraser, HelpCircle, ListFilter, Maximize2, Minimize2, MoreHorizontal, Plus, Radio, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { SetQuote, type HeaderQuote } from "@/components/layout/QuoteContext";
import { Card, cx } from "@/components/ui/Card";
import { ScrollEdges } from "@/components/ui/ScrollEdges";
import { fmtDate, fmtDateShort, fmtPct, fmtPrice, fmtRatio, fmtTime, fmtVolume } from "@/lib/format";
import { useTheme } from "@/lib/useTheme";
import type { Analysis, Bar, ChartEvent, RealtimeBar, RealtimeCandle, VolumeNote, VolumeNoteKind } from "@/lib/types";
import { useRealtime } from "@/lib/useRealtime";
import { useScrollEdges } from "@/lib/useScrollEdges";
import { useChartFocus } from "./ChartFocus";
import { useLearnMode } from "./LearnMode";
import { StateMark } from "./EventState";
import { modelOf } from "./insight";
import { baseKind, currentRange, KindBadge, kindToken, rangeStructure, StatusMark } from "./wyckoffUi";
import { EventLabels, FocusMarker, PaneLabel, PhaseBands, RangeBoxes, StageStrip } from "./chartPrimitives";
import { sameIsoWeek, tickLabel, timeToIso } from "./chartTime";

const RIGHT_GAP = 4;          // số ô trống bên phải nến cuối
const DENSE_BARS = 160;       // nhìn rộng hơn: ẩn chữ sự kiện của các cấu trúc cũ để biểu đồ đỡ dày
const MIN_VISIBLE_BARS = 10;
const ZOOM_STEP = 1.25;

/** Trạng thái vẽ của nhãn sự kiện theo mô hình thống nhất: đang hình thành nhạt hơn xác nhận, vô hiệu vẽ như bác bỏ. */
function chartStatusOf(d: Analysis) {
  const events = modelOf(d).events;
  return (e: ChartEvent): "potential" | "developing" | "confirmed" | "rejected" => {
    const m = e.current ? events.find((x) => x.e.date === e.t && x.kind === baseKind(e.kind)) : undefined;
    if (!m) return e.status;
    return m.state === "developing" ? "developing" : m.state === "confirmed" ? "confirmed" : m.state === "detected" ? "potential" : "rejected";
  };
}

const phaseBandLabel = (phase: string) => (phase === "invalid" ? "Vô hiệu" : phase === "potential" ? "Chờ" : phase);
const STAGE_STRIP_ALPHA = 0.3;
const POTENTIAL_STRIP_ALPHA = 0.14;
const VOLUME_PX = 150;        // chiều cao pane khối lượng (px, 10/12/2026) khi khung đủ cao
const VOLUME_SHARE = 0.24;    // khung thấp (màn laptop 768px) thì pane khối lượng tối đa 24% vùng vẽ, nhường chỗ cho vùng giá
const volumePx = (boxH: number) => Math.min(VOLUME_PX, Math.round((boxH - TIME_AXIS_PX) * VOLUME_SHARE));
const TIME_AXIS_PX = 28;      // dải ngày ở đáy biểu đồ, không thuộc pane nào
const MARGIN_TOP_PX = 64;     // lề trên vùng giá: dòng OHLCV nổi (~20px) + nhãn sự kiện trên nến
const MARGIN_BOTTOM_PX = 48;  // lề dưới vùng giá: nhãn sự kiện dưới nến
const SAME_LEVEL_PCT = 0.15;  // hai mức cách nhau dưới 0,15% coi là trùng, chỉ vẽ một đường

type Span = { from: number; to: number };
const LIVE_NOTE = "Nến đang hình thành, chưa dùng cho phân tích";

/** Nến realtime trên biểu đồ. Khung tuần cùng tuần với nến cuối thì thay nến cuối (API đã gộp cả tuần), còn lại nối thêm. */
type Live = { bar: RealtimeCandle; index: number; time: string };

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

function LiveReadout({ d, live }: { d: Analysis; live: Live }) {
  const bar = live.bar;
  const prev = live.index > 0 ? d.bars[live.index - 1] : null;
  return (
    <span title={LIVE_NOTE} className={READOUT}>
      {fmtDateShort(bar.t, "full")} <Ohlcv bar={bar} prev={prev} />
      <span className="text-live"> · đang hình thành</span>
    </span>
  );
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

/** O H L C, biến động và khối lượng một nến; chữ cái nhạt, số đậm như bảng giá. */
function Ohlcv({ bar, prev }: { bar: Bar | RealtimeCandle; prev: Bar | null }) {
  const chg = prev ? (bar.c / prev.c - 1) * 100 : null;
  const k = (t: string) => <span className="text-muted">{t}</span>;
  return (
    <>
      {k("O")} {fmtPrice(bar.o)} {k("H")} {fmtPrice(bar.h)} {k("L")} {fmtPrice(bar.l)} {k("C")} {fmtPrice(bar.c)}{" "}
      {chg != null && <span className={chg >= 0 ? "text-pos" : "text-neg"}>{fmtPct(chg)}</span>} {k("KL")} {fmtVolume(bar.v)}
    </>
  );
}

const READOUT = "font-mono text-[11px] text-fg tabular-nums wide:text-xs";

/** OHLCV của nến đang trỏ ở góc phải đầu biểu đồ. Bỏ mã, pha (đã có ở thanh mã và cột Chẩn đoán); EMA chỉ khi bật lớp EMA. */
function Readout({ d, index, ema }: { d: Analysis; index: number; ema: boolean }) {
  const bar: Bar = d.bars[index];
  const prev = index > 0 ? d.bars[index - 1] : null;
  return (
    <span title={bar.vr != null ? `Khối lượng ${fmtRatio(bar.vr)} lần trung bình 20 phiên` : undefined} className={READOUT}>
      <span className="text-muted">{fmtDateShort(bar.t, "full")}</span> <Ohlcv bar={bar} prev={prev} />
      {ema && bar.ema_fast != null && <> <span className="text-ema-fast">EMA{d.ema_periods[0]} {fmtPrice(bar.ema_fast)}</span></>}
      {ema && bar.ema_slow != null && <> <span className="text-ema-slow">EMA{d.ema_periods[1]} {fmtPrice(bar.ema_slow)}</span></>}
    </span>
  );
}

type LayerId = "range" | "phase" | "events" | "levels" | "ema" | "volume" | "vsa" | "rejected";
type Layers = Record<LayerId, boolean>;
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

const TIP_W = 248;

// Giải nghĩa thuật ngữ khi bật Chế độ Giải thích (định nghĩa cố định, con số nằm trong câu của engine)
const VSA_HELP: Record<VolumeNoteKind, string> = {
  selling_climax: "Bán cao trào: phiên bán tháo khối lượng rất lớn sau nhịp giảm dài, thường đánh dấu lúc lực bán cạn dần.",
  buying_climax: "Mua cao trào: phiên mua hưng phấn khối lượng rất lớn sau nhịp tăng dài, thường là lúc cầu muộn đổ vào.",
  absorption: "Hấp thụ cung: khối lượng lớn nhưng giá không giảm sâu, nghĩa là có bên nhận hết lượng bán.",
  selling_pressure: "Áp lực bán: giá vượt lên nhưng bị bán xuống đóng cửa thấp với khối lượng lớn.",
  spike: "Khối lượng đột biến: khối lượng bất thường chưa rõ phía nào thắng, cần xem các phiên sau.",
  no_supply: "Cạn cung: phiên giảm với khối lượng rất thấp, ít người còn muốn bán ở mức giá này.",
  no_demand: "Cạn cầu: phiên tăng với khối lượng rất thấp, nhịp tăng thiếu người mua theo.",
};
const VSA_TONE: Record<VolumeNote["tone"], string> = { pos: "text-pos", neg: "text-neg", event: "text-event" };

/** Thẻ giải thích nhãn khối lượng VSA của nến đang trỏ, đặt ngay trên pane khối lượng như mockup. */
function VolumeTooltip({ note, x, width, learn, volH }: { note: VolumeNote; x: number; width: number; learn: boolean; volH: number }) {
  const left = x + 16 + TIP_W > width ? Math.max(x - 16 - TIP_W, 4) : x + 16;
  return (
    <div role="tooltip" style={{ left, width: TIP_W, bottom: volH + TIME_AXIS_PX + 8 }} className="pointer-events-none absolute z-20 flex flex-col gap-1 rounded-lg border border-line-strong bg-raised/95 p-3 text-xs shadow-lg backdrop-blur-sm">
      <span className="flex items-baseline gap-1.5">
        <span className={cx("font-semibold", VSA_TONE[note.tone])}>{note.label}</span>
        <span className="font-mono text-muted tabular-nums">· {fmtDate(note.t)}</span>
      </span>
      <span className="leading-snug text-fg-2 tabular-nums">{note.text}</span>
      {learn && <span className="mt-1 border-t border-line pt-1.5 leading-snug text-muted">{VSA_HELP[note.kind]}</span>}
    </div>
  );
}

/** Tooltip khi con trỏ (chuột hoặc phím mũi tên) nằm trên nến có sự kiện: tên, trạng thái, ngày, giá, khối lượng và bằng
 *  chứng định lượng nếu sự kiện thuộc cấu trúc hiện tại (danh sách `events`). Không có sự kiện thì không hiện. */
function EventTooltip({ d, index, x, showRejected, hidden, width }: { d: Analysis; index: number; x: number; showRejected: boolean; hidden: string[]; width: number }) {
  const bar = d.bars[index];
  if (!bar) return null;
  const evs = d.chart_events.filter((e) => e.i === index && (showRejected || e.status !== "rejected") && !hidden.includes(baseKind(e.kind)));
  if (!evs.length) return null;
  const left = x + 16 + TIP_W > width ? Math.max(x - 16 - TIP_W, 4) : x + 16;
  return (
    <div role="tooltip" style={{ left, width: TIP_W }} className="pointer-events-none absolute top-8 z-20 flex flex-col gap-2 rounded-lg border border-line-strong bg-raised/95 p-3 text-xs shadow-lg backdrop-blur-sm">
      {evs.map((e) => {
        const detail = d.events.find((w) => w.kind === e.kind && w.date === e.t);
        const me = detail ? modelOf(d).byId.get(detail.id) : undefined;
        return (
          <div key={`${e.kind}-${e.i}`} className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <KindBadge kind={e.kind} />
              {me ? <StateMark state={me.state} /> : <StatusMark status={e.status} />}
            </div>
            {detail && <span className="text-[13px] leading-snug font-semibold text-fg">{detail.text}</span>}
            {!e.current && <span className="text-muted">Thuộc cấu trúc trước</span>}
          </div>
        );
      })}
      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-t border-line pt-2 font-mono tabular-nums">
        <dt className="text-muted">Ngày</dt><dd className="m-0 text-right text-fg">{fmtDate(bar.t)}</dd>
        <dt className="text-muted">Đóng cửa</dt><dd className="m-0 text-right text-fg">{fmtPrice(bar.c)}</dd>
        <dt className="text-muted">Khối lượng</dt>
        <dd className="m-0 text-right text-fg">{fmtVolume(bar.v)}{bar.vr != null && <span className="text-muted"> · {fmtRatio(bar.vr)}× TB20</span>}</dd>
        {(() => {
          const detail = evs.map((e) => d.events.find((w) => w.kind === e.kind && w.date === e.t)).find(Boolean);
          if (!detail) return null;
          return (
            <>
              <dt className="text-muted">Biên độ</dt><dd className="m-0 text-right text-fg">{fmtRatio(detail.spread_atr)}× ATR</dd>
              <dt className="text-muted">Vị trí đóng cửa</dt><dd className="m-0 text-right text-fg">{fmtRatio(detail.close_pos)}</dd>
              {detail.confirmed_date && detail.confirmed_date !== detail.date && (
                <><dt className="text-muted">Ghi nhận</dt><dd className="m-0 text-right text-fg">{fmtDate(detail.confirmed_date)}</dd></>
              )}
            </>
          );
        })()}
      </dl>
      {evs.some((e) => d.events.some((w) => w.date === e.t)) && <span className="text-[11px] text-muted">Bấm vào nến để mở chi tiết sự kiện</span>}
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

/** `footer`: phần chân thẻ biểu đồ (Nhật ký sự kiện), nằm trong thẻ để hai cột bên cao bằng thẻ. */
export function PriceChart({ data: d, footer }: { data: Analysis; footer?: ReactNode }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<{
    chart: IChartApi;
    candles: ISeriesApi<"Candlestick">;
    volume: ISeriesApi<"Histogram"> | null;
    base: { candles: CandlestickData<Time>[]; volume: HistogramData<Time>[] };
    liveColor: string;
    hollow: string;
    applied: boolean;   // đang có nến realtime trên biểu đồ
    focus: FocusMarker; // tô sáng phiên của sự kiện đang chọn ở danh sách bên phải
  } | null>(null);
  const viewRef = useRef<Span | null>(null);       // khung nhìn hiện tại, giữ lại khi dữ liệu được làm mới
  const shownRef = useRef("");                     // mã-khung đang vẽ: đổi mã thì bỏ khung nhìn của mã cũ
  const presetRef = useRef<PresetId | null>("default");
  const expectedRef = useRef<Span | null>(null);   // khung nhìn của nút đang chọn; người dùng zoom / kéo -> bỏ chọn
  const gestureRef = useRef(false);                // đã có thao tác trên biểu đồ (phân biệt với đổi kích thước)
  const cursorRef = useRef<number | null>(null);   // con trỏ điều khiển bằng bàn phím
  const countRef = useRef(0);                        // số nến đang vẽ, kể cả nến realtime, cho crosshair
  const [hover, setHover] = useState<number | null>(null);
  const [tip, setTip] = useState<{ x: number; w: number } | null>(null);   // tọa độ x của nến dưới con trỏ và bề rộng biểu đồ, đặt tooltip sự kiện
  const [hiddenKinds, setHiddenKinds] = useState<string[]>([]);   // loại sự kiện đang tắt (lọc từng loại)
  const theme = useTheme();   // đổi giao diện (#73): dựng lại biểu đồ với màu mới
  const [preset, setPreset] = useState<PresetId | null>("default");
  const [layers, setLayers] = useState<Layers>(DEFAULT_LAYERS);
  const focus = useChartFocus();
  const { on: learn } = useLearnMode();
  const [volH, setVolH] = useState(VOLUME_PX);
  const noteAt = useMemo(() => new Map((d.volume_notes ?? []).map((v) => [v.i, v])), [d.volume_notes]);
  useEffect(() => {
    presetRef.current = preset;
  }, [preset]);
  const focusRef = useRef(focus);       // biểu đồ dựng một lần theo dữ liệu, bấm marker đọc context mới nhất qua ref
  const layersBeforeClean = useRef<Layers>(DEFAULT_LAYERS);
  useEffect(() => {
    focusRef.current = focus;
  }, [focus]);
  const realtime = useRealtime(d.symbol, d.timeframe);
  const live = placeLive(d, realtime.data);
  const n = d.bars.length;
  const count = n + (live && live.index === n ? 1 : 0);
  useEffect(() => {
    countRef.current = count;
  }, [count]);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const css = getComputedStyle(box); // trong khung `.wy-terminal` thì lấy bộ màu của trang Wyckoff
    const color = (name: string) => css.getPropertyValue(`--color-${name}`).trim();
    const fontFamily = getComputedStyle(box).fontFamily;
    const narrow = box.clientWidth < 560;

    const chart = createChart(box, {
      width: box.clientWidth,
      height: box.clientHeight,
      layout: {
        background: { type: ColorType.Solid, color: color("surface") },
        textColor: color("muted"),
        fontFamily,
        fontSize: narrow ? 10 : 11,   // màn hẹp: trục giá hẹp hơn, nhường chỗ cho nến
        panes: { separatorColor: color("line-strong"), separatorHoverColor: color("line") },
      },
      grid: { vertLines: { visible: false }, horzLines: { color: color("grid") } },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: color("fg-2"), labelBackgroundColor: color("raised") },
        horzLine: { color: color("fg-2"), labelBackgroundColor: color("raised") },
      },
      // Chừa chỗ trên / dưới cho nhãn sự kiện: đặt theo px ở `fitMargins` khi biết chiều cao vùng giá
      rightPriceScale: { borderColor: color("line-strong"), scaleMargins: { top: 0.14, bottom: 0.16 } },
      timeScale: {
        borderColor: color("line-strong"),
        rightOffset: RIGHT_GAP,
        minBarSpacing: 0.1,
        fixLeftEdge: true,
        tickMarkFormatter: tickLabel,
      },
      localization: { locale: "vi-VN", timeFormatter: (t: Time) => fmtDate(timeToIso(t)) },
      // Vuốt dọc trên điện thoại vẫn cuộn trang; vuốt ngang để kéo biểu đồ
      handleScroll: { vertTouchDrag: false },
    });

    const event = color("event");
    const candles = chart.addSeries(CandlestickSeries, {
      upColor: color("pos"),
      downColor: color("neg"),
      wickUpColor: color("pos"),
      wickDownColor: color("neg"),
      // Viền cùng màu thân để nến đã đóng trông như cũ; nến realtime thân rỗng, viền màu live
      borderVisible: true,
      borderUpColor: color("pos"),
      borderDownColor: color("neg"),
      // Giá hiện tại: nét liền mảnh, khác nét đứt của biên TR và nét chấm của các mức
      priceLineVisible: layers.levels,
      priceLineStyle: LineStyle.Solid,
      priceLineWidth: 1,
      priceLineColor: color("fg-2"),
      priceFormat: { type: "custom", formatter: fmtPrice, minMove: 0.01 },
    });
    const baseCandles = d.bars.map((b) => ({ time: b.t as Time, open: b.o, high: b.h, low: b.l, close: b.c }));
    candles.setData(baseCandles);
    if (layers.phase) candles.attachPrimitive(
      new PhaseBands(
        d.phase_segments.map((g) => ({ ...g, label: phaseBandLabel(g.phase), color: color(`phase-${g.phase.toLowerCase()}`), fill: g.phase !== "potential" && g.phase !== "invalid" })),
        `600 11px ${fontFamily}`,
      ),
    );
    // Gắn sau dải pha để nằm đè lên; viền giúp vùng giao dịch nổi trên mọi màu pha
    if (layers.range) candles.attachPrimitive(
      new RangeBoxes(d.ranges.map((r) => {
        // Range tô theo cấu trúc của dải giai đoạn trùng nó (cùng màu dải ở đáy): tích lũy vàng, tái tích lũy xanh, phân phối và tái phân phối đỏ,
        // chưa phân định vàng nhạt
        const st = rangeStructure(r, d.stage_segments);
        const c = st?.kind === "distribution" ? color("neg") : st?.kind === "accumulation" ? color("event") : st ? color("pos") : color("event-dim");
        return {
          ...r, color: c, opacity: r.current ? 0.07 : 0.035, borderOpacity: r.current ? 0.7 : 0.3,
          label: narrow ? undefined : `TR#${r.id}${st ? ` · ${st.label}` : ""}`,
        };
      }), color("pos"), `600 10px ${fontFamily}`, color("surface")),
    );
    // Mức giá: biên TR nét đứt xám; mức xác nhận / vô hiệu nét chấm xanh / đỏ, tên theo vị trí so với giá (kháng cự phía
    // trên, hỗ trợ phía dưới); mục tiêu P&F chấm thưa vàng. Mức trùng biên TR (hoặc trùng nhau) chỉ vẽ một lần.
    if (layers.levels) {
      const lastClose = d.bars[d.bars.length - 1]?.c ?? 0;
      const drawn: number[] = [];
      const line = (price: number, lineColor: string, style: LineStyle, title: string) => {
        if (drawn.some((p) => Math.abs(p / price - 1) * 100 < SAME_LEVEL_PCT)) return;
        drawn.push(price);
        candles.createPriceLine({ price, color: lineColor, lineWidth: 1, lineStyle: style, axisLabelVisible: true, title: narrow ? "" : title });
      };
      const cr = currentRange(d);
      if (cr?.current) {
        line(cr.range.resistance, color("fg-2"), LineStyle.Dashed, "TR cao");
        line(cr.range.support, color("fg-2"), LineStyle.Dashed, "TR thấp");
      }
      for (const lv of d.levels) {
        if (lv.price == null) continue;
        line(lv.price, color(lv.type === "confirm" ? "pos" : "neg"), LineStyle.Dotted, lv.price >= lastClose ? "Kháng cự" : "Hỗ trợ");
      }
      for (const t of [d.target, d.target_down]) {
        if (t) line(t.conservative, event, LineStyle.SparseDotted, `P&F ${t.direction === "up" ? "↑" : "↓"}`);
      }
    }

    // EMA Cross: chỉ để tham khảo, không dùng trong phân loại Wyckoff
    const emaLine = (name: string) => chart.addSeries(LineSeries, { color: color(name), lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, visible: layers.ema });
    const emaFast = emaLine("ema-fast");
    emaFast.setData(d.bars.flatMap((b) => (b.ema_fast != null ? [{ time: b.t as Time, value: b.ema_fast }] : [])));
    const emaSlow = emaLine("ema-slow");
    emaSlow.setData(d.bars.flatMap((b) => (b.ema_slow != null ? [{ time: b.t as Time, value: b.ema_slow }] : [])));
    if (layers.ema) createSeriesMarkers(emaFast, d.ema_crosses.map((x) => ({
      time: d.bars[x.i].t as Time, position: "inBar" as const, shape: "circle" as const, size: 0.5, color: color(x.up ? "pos" : "neg"),
    })));

    const chartStatus = chartStatusOf(d);
    if (layers.events) candles.attachPrimitive(new EventLabels(
      d.chart_events
        .filter((e) => (layers.rejected || e.status !== "rejected") && !hiddenKinds.includes(baseKind(e.kind)))
        .map((e) => ({ ...e, status: chartStatus(e), high: d.bars[e.i].h, low: d.bars[e.i].l, color: color(kindToken(e.kind)) })),
      { major: `700 11px ${fontFamily}`, minor: `500 10px ${fontFamily}` },
      color("surface"),
      DENSE_BARS,
    ));
    const stageColor = {
      up: color("pos"), down: color("neg"), up_potential: color("pos"), down_potential: color("neg"),
      range: color("event-dim"), accumulation: color("event"), accumulation_developing: color("event"), accumulation_potential: color("event"),
      reaccumulation: color("pos"), reaccumulation_developing: color("pos"), reaccumulation_potential: color("pos"),
      distribution: color("neg"), distribution_developing: color("neg"), distribution_potential: color("neg"),
      redistribution: color("neg"), redistribution_developing: color("neg"), redistribution_potential: color("neg"), none: color("pending"),
    };
    if (layers.phase) candles.attachPrimitive(new StageStrip(
      d.stage_segments.map((s) => ({ ...s, color: stageColor[s.kind], alpha: s.kind.endsWith("_potential") || s.kind.endsWith("_developing") ? POTENTIAL_STRIP_ALPHA : STAGE_STRIP_ALPHA })),
      color("fg"),
      `600 11px ${fontFamily}`,
    ));
    const focusMarker = new FocusMarker(event, color("bg"), `600 11px ${fontFamily}`);
    candles.attachPrimitive(focusMarker);
    // Đổi mã / khung (Dashboard sống qua các lần đổi mã): khung nhìn theo nút đang chọn của mã mới, biểu đồ hiện dần
    const shownKey = `${d.symbol}-${d.timeframe}`;
    const switched = shownRef.current !== "" && shownRef.current !== shownKey;
    if (shownRef.current !== shownKey) viewRef.current = null;
    shownRef.current = shownKey;
    if (switched && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      box.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
    }
    const initial = viewRef.current ?? presetSpan(presetRef.current ?? "default", d);

    // Pane khối lượng: phiên tăng xanh nhạt, phiên giảm đỏ nhạt; phiên SC đỏ đậm, SOS xanh đậm; đường TB20
    const eventAt = new Map(d.chart_events.filter((e) => e.current).map((e) => [e.i, e.kind]));
    const volumeFormat = { type: "custom", formatter: fmtVolume, minMove: 1 } as const;
    const baseVolume = d.bars.map((b, i) => {
      const kind = eventAt.get(i);
      const up = b.c >= b.o;
      return { time: b.t as Time, value: b.v, color: color(kind === "SC" ? "neg" : kind === "SOS" ? "pos" : up ? "pos-dim" : "neg-dim") };
    });
    // Lề trên / dưới của vùng giá tính bằng px (21/12/2026): trên đủ cho dòng OHLCV nổi góc trái và nhãn sự kiện xếp hai
    // tầng, dưới đủ cho nhãn dưới nến (cộng dải giai đoạn khi bật lớp Pha), để nhãn không bị cắt hay đè dòng OHLCV
    const fitMargins = (priceH: number) => {
      if (priceH <= 0) return;
      const top = Math.min(0.3, MARGIN_TOP_PX / priceH);
      const bottom = Math.min(0.3, (MARGIN_BOTTOM_PX + (layers.phase ? 16 : 0)) / priceH);
      candles.priceScale().applyOptions({ scaleMargins: { top, bottom } });
    };
    let volume: ISeriesApi<"Histogram"> | null = null;
    let sizePanes: () => void = () => fitMargins(box.clientHeight - TIME_AXIS_PX);
    if (layers.volume) {
      volume = chart.addSeries(HistogramSeries, { priceFormat: volumeFormat, priceLineVisible: false, lastValueVisible: false }, 1);
      volume.setData(baseVolume);
      volume.attachPrimitive(new PaneLabel("Khối lượng", color("muted"), `12px ${fontFamily}`));
      const volumeMa = chart.addSeries(LineSeries, {
        color: event,
        lineWidth: 1,
        lineStyle: LineStyle.SparseDotted,
        priceFormat: volumeFormat,
        priceLineVisible: false,
        crosshairMarkerVisible: false,
        title: narrow ? "" : "TB20",
      }, 1);
      volumeMa.setData(d.bars.flatMap((b) => (b.vma ? [{ time: b.t as Time, value: b.vma }] : [])));
      const [pricePane, volumePane] = chart.panes();
      // Pane khối lượng giữ volumePx theo chiều cao khung, phần còn lại cho vùng giá; tính lại khi khung đổi cỡ
      sizePanes = () => {
        const vol = volumePx(box.clientHeight);
        const plot = Math.max(box.clientHeight - TIME_AXIS_PX, vol * 2);
        pricePane.setStretchFactor(plot - vol);
        volumePane.setStretchFactor(vol);
        setVolH(vol);
        fitMargins(plot - vol);
      };
      sizePanes();
      // Nhãn khối lượng VSA: chấm trên cột khối lượng, màu theo phía cung / cầu; xem quá DENSE_BARS nến thì chỉ nhãn mạnh
      if (layers.vsa && d.volume_notes?.length) {
        const vsa = createSeriesMarkers(volume, []);
        const marks = (strongOnly: boolean) => (d.volume_notes ?? [])
          .filter((v) => !strongOnly || v.strong)
          .map((v) => ({ time: v.t as Time, position: "aboveBar" as const, shape: "circle" as const, size: v.strong ? 0.9 : 0.6, color: color(v.tone) }));
        let dense: boolean | null = null;
        const sync = (span: number) => {
          const next = span > DENSE_BARS;
          if (next !== dense) { dense = next; vsa.setMarkers(marks(next)); }
        };
        sync(initial.to - initial.from);
        chart.timeScale().subscribeVisibleLogicalRangeChange((r) => { if (r) sync(r.to - r.from); });
      }
    }

    if (!volume) sizePanes();
    if (!viewRef.current) expectedRef.current = initial;
    chart.timeScale().setVisibleLogicalRange(initial);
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
      const ok = i !== null && i >= 0 && i < Math.max(countRef.current, d.bars.length);
      setHover(ok ? i : null);
      setTip(ok && param.point ? { x: param.point.x, w: box.clientWidth } : null);
    });

    // Bấm vào nến có sự kiện (đang hiện trên biểu đồ) thì mở bảng Chi tiết sự kiện cạnh biểu đồ
    chart.subscribeClick((param) => {
      if (!layers.events || param.logical === undefined) return;
      // Dung sai ±2 nến quanh điểm bấm để chạm được marker nhỏ; ưu tiên nến gần nhất
      const at = Math.round(param.logical);
      for (const k of [0, -1, 1, -2, 2]) {
        const bar = d.bars[at + k];
        const hit = bar && d.events.find((e) => e.date === bar.t && (layers.rejected || e.status !== "rejected") && !hiddenKinds.includes(baseKind(e.kind)));
        if (hit) {
          focusRef.current?.openDetail({ id: hit.id, kind: hit.kind, date: hit.date });
          return;
        }
      }
    });

    // Giữ khung nhìn của nút đang chọn khi vùng vẽ đổi rộng (đổi kích thước; lần đo trục giá đầu tiên)
    const keepExpected = () => {
      if (expectedRef.current) chart.timeScale().setVisibleLogicalRange(expectedRef.current);
    };
    const ro = new ResizeObserver(() => {
      chart.resize(box.clientWidth, box.clientHeight);
      sizePanes();
      keepExpected();
    });
    ro.observe(box);
    const settle = requestAnimationFrame(keepExpected);
    const markGesture = () => {
      gestureRef.current = true;
    };
    const gestures = ["wheel", "pointerdown", "touchstart"] as const;
    for (const g of gestures) box.addEventListener(g, markGesture, { capture: true, passive: true });
    let alive = true;
    document.fonts?.ready.then(() => {
      if (alive) chart.applyOptions({ layout: { fontFamily } }); // vẽ lại sau khi font tự host đã tải
    });
    chartRef.current = {
      chart, candles, volume, base: { candles: baseCandles, volume: baseVolume },
      liveColor: color("live"), hollow: color("surface"), applied: false, focus: focusMarker,
    };

    return () => {
      alive = false;
      cancelAnimationFrame(settle);
      for (const g of gestures) box.removeEventListener(g, markGesture, { capture: true });
      ro.disconnect();
      chartRef.current = null;
      chart.remove();
    };
  }, [d, layers, theme, hiddenKinds]);

  // Nến realtime vẽ đè lên dữ liệu đã đóng, không có nhãn sự kiện hay pha; tắt thì trả lại dữ liệu gốc.
  // Chạy sau effect dựng biểu đồ nên dựng lại (đổi giao diện, dữ liệu) vẫn vẽ lại nến này.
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
  }, [live?.time, lb?.o, lb?.h, lb?.l, lb?.c, lb?.v, d, layers, theme, hiddenKinds]); // eslint-disable-line react-hooks/exhaustive-deps

  // Tô sáng sự kiện đang rê chuột / ghim ở danh sách bên phải. Chạy sau effect dựng biểu đồ nên dựng lại vẫn giữ.
  const target = focus?.active ?? null;
  const focusIndex = target ? barIndexOf(d, target.date) : -1;
  useEffect(() => {
    chartRef.current?.focus.set(target && focusIndex >= 0 ? { i: focusIndex, label: `${target.kind} · ${fmtDateShort(target.date, "full")}` } : null);
  }, [target, focusIndex, d, layers, theme, hiddenKinds]);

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
    setHover(i);
    const x = c.chart.timeScale().logicalToCoordinate(i as Logical);
    setTip(x === null ? null : { x, w: boxRef.current?.clientWidth ?? 0 });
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
      setHover(null);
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
            setHover(null);
            setTip(null);
            chartRef.current?.chart.clearCrosshairPosition();
          }}
          data-chart-box
          className="relative h-[clamp(320px,calc(100svh-290px),480px)] w-full overflow-hidden rounded-lg font-mono sm:max-wide:h-[clamp(420px,calc(100svh-300px),560px)] wide:h-[var(--chart-h,620px)]"
        />
        {/* OHLCV của nến đang trỏ (nến cuối khi không trỏ), nổi ở góc trái trên như TradingView; không chặn chuột */}
        <div aria-live="off" className="pointer-events-none absolute top-1 left-1.5 z-10 max-w-[calc(100%-72px)] rounded bg-surface/80 px-1 leading-4">
          {live && (hover ?? live.index) === live.index ? <LiveReadout d={d} live={live} /> : <Readout d={d} index={Math.min(hover ?? n - 1, n - 1)} ema={layers.ema} />}
        </div>
        {layers.events && hover != null && tip != null && (
          <EventTooltip d={d} index={hover} x={tip.x} showRejected={layers.rejected} hidden={hiddenKinds} width={tip.w} />
        )}
        {layers.volume && layers.vsa && hover != null && tip != null && noteAt.get(hover) && (
          <VolumeTooltip note={noteAt.get(hover)!} x={tip.x} width={tip.w} learn={learn} volH={volH} />
        )}
      </div>
      {footer}
    </Card>
  );
}
