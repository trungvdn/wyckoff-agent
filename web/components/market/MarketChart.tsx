"use client";

// Biểu đồ VN-Index của trang Thị trường. Hai chế độ:
// - Tổng quan: đường đóng cửa (vùng tô nhạt) và khối lượng, dễ đọc cho người mới.
// - Kỹ thuật: nến, EMA9/21, SMA50/200, khối lượng kèm TB20, đường mốc đảo chiều (SMA nhanh), dấu đỉnh và đáy 250 phiên,
//   dải xu hướng dưới cùng.
// Khung 1 ngày là đường điểm trong phiên (5 phút) từ `/api/market/indices-intraday`: xanh trên tham chiếu, đỏ dưới, đường
// tham chiếu vàng nét đứt. Các khung còn lại là nến ngày từ `/api/market`; trong giờ giao dịch thêm một nến tạm của phiên
// đang chạy (mở, cao, thấp và điểm hiện tại của thanh chỉ số), vẽ nhạt hơn và không có chỉ báo. Mọi số do API trả.
// Số mới về (tự làm mới, bấm Làm mới) chỉ thay dữ liệu của series: không dựng lại biểu đồ, không đổi khung đang xem hay
// mức zoom người dùng đã kéo. Con lăn chuột chỉ zoom khi toàn màn hình (cuộn trang qua biểu đồ không làm đổi khung); kéo
// hoặc zoom tay thì nút khung bỏ chọn và hiện "Tùy chỉnh". Cấu hình (chế độ, khung, đường bật tắt) lưu khi người dùng đổi.
import {
  AreaSeries,
  BaselineSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LastPriceAnimationMode,
  LineSeries,
  LineStyle,
  TickMarkType,
  createChart,
  createSeriesMarkers,
  type AutoscaleInfo,
  type IChartApi,
  type IPriceLine,
  type IPrimitivePaneRenderer,
  type IPrimitivePaneView,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type ISeriesPrimitive,
  type SeriesAttachedParameter,
  type SeriesType,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import { ChartCandlestick, ChartSpline, Maximize2, Minimize2, RotateCcw, SlidersHorizontal } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PaneLabel, StageStrip } from "@/components/dashboard/chartPrimitives";
import { tickLabel, timeToIso } from "@/components/dashboard/chartTime";
import { cx } from "@/components/ui/Card";
import { getMarketIntraday5D } from "@/lib/api";
import { fmtDate, fmtDateShort, fmtPct2, fmtPrice, fmtRatio, fmtVolume } from "@/lib/format";
import { useTheme } from "@/lib/useTheme";
import type { MarketIndexCard, MarketIntraday5D, MarketOverview } from "@/lib/types";

const RIGHT_GAP = 4;
const NARROW_PX = 560;
const STRIP_MARGIN = 0.18; // phần đáy pane khối lượng chừa cho dải xu hướng
const STORE_KEY = "p2p.market.chart.v1";

export type RangeId = "1D" | "5D" | "1M" | "3M" | "6M" | "YTD" | "1Y" | "3Y" | "ALL";
export type ChartMode = "overview" | "technical";
/** Đường bật tắt được; `ref`: đường đóng cửa phiên trước, `marks`: dấu đỉnh, đáy 250 phiên. */
export type LineId = "ema_fast" | "ema_slow" | "sma_fast" | "sma_slow" | "vma" | "volume" | "ref" | "marks";

export const RANGES: { id: RangeId; title: string; months?: number; sessions?: number }[] = [
  { id: "1D", title: "Trong phiên (5 phút)" },
  { id: "5D", title: "5 phiên", sessions: 5 },
  { id: "1M", title: "1 tháng", months: 1 },
  { id: "3M", title: "3 tháng", months: 3 },
  { id: "6M", title: "6 tháng", months: 6 },
  { id: "YTD", title: "Từ đầu năm" },
  { id: "1Y", title: "1 năm", months: 12 },
  { id: "3Y", title: "3 năm", months: 36 },
  { id: "ALL", title: "Toàn bộ dữ liệu" },
];
// Nhãn chuẩn của các nền tảng biểu đồ (tên đầy đủ tiếng Việt ở `title` của nút)
const RANGE_LABEL: Record<RangeId, string> = { "1D": "1D", "5D": "5D", "1M": "1M", "3M": "3M", "6M": "6M", YTD: "YTD", "1Y": "1Y", "3Y": "3Y", ALL: "ALL" };

type MaId = "ema_fast" | "ema_slow" | "sma_fast" | "sma_slow";
const MA_IDS: readonly MaId[] = ["ema_fast", "ema_slow", "sma_fast", "sma_slow"];
/** Đường trung bình hiện mặc định theo khung (người dùng chưa tự bật tắt): khung ngắn chỉ đường nhanh để nến không bị
 *  ép theo đường xa vùng giá. 5D: chỉ nến; 1M: EMA9, EMA21; 3M: EMA21, SMA50; 6M: SMA50, SMA200; dài hơn: đủ 4 đường. */
const MA_DEFAULT: Partial<Record<RangeId, readonly MaId[]>> = {
  "5D": [], "1M": ["ema_fast", "ema_slow"], "3M": ["ema_slow", "sma_fast"], "6M": ["sma_fast", "sma_slow"],
};
function defaultOff(range: RangeId): Set<LineId> {
  const on = MA_DEFAULT[range];
  return new Set(on ? MA_IDS.filter((id) => !on.includes(id)) : []);
}

/** Mốc 5 phút của một phiên HOSE (09:15–11:25, 13:00–14:30 và ATC 14:45): trục thời gian kéo tới cuối phiên. */
const SESSION_SLOTS: string[] = (() => {
  const out: string[] = [];
  const add = (from: number, to: number) => { for (let m = from; m <= to; m += 5) out.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`); };
  add(9 * 60 + 15, 11 * 60 + 25);
  add(13 * 60, 14 * 60 + 30);
  out.push("14:45");
  return out;
})();

type Span = { from: number; to: number };

/** Nến tạm của phiên đang giao dịch (chưa có trong phân tích cuối ngày). */
export type LiveBar = { t: string; o: number; h: number; l: number; c: number };

export function rangeSpan(id: RangeId, d: MarketOverview, extra = 0): Span {
  const n = d.bars.length + extra;
  const to = n - 1 + RIGHT_GAP;
  const r = RANGES.find((x) => x.id === id);
  if (id === "ALL" || !r || n === 0) return { from: 0, to };
  if (r.sessions) return { from: Math.max(n - r.sessions, 0) - 0.5, to: n - 1 + 1 };
  let iso: string;
  if (id === "YTD") {
    iso = `${d.bars[d.bars.length - 1].t.slice(0, 4)}-01-01`;
  } else {
    const cutoff = new Date(`${d.bars[d.bars.length - 1].t}T00:00:00Z`);
    cutoff.setUTCMonth(cutoff.getUTCMonth() - (r.months ?? 12));
    iso = cutoff.toISOString().slice(0, 10);
  }
  return { from: Math.max(d.bars.findIndex((b) => b.t >= iso), 0), to };
}

/** Đường nét đứt ngang pane giá kèm nhãn ở lề trái (mốc đảo chiều, tham chiếu). Con số do API trả, chỉ vẽ. */
class LevelLine implements ISeriesPrimitive<Time> {
  private series: ISeriesApi<SeriesType> | null = null;
  private readonly views: IPrimitivePaneView[];

  /** `alpha`: độ đậm (đường tham chiếu nhạt hơn ở khung dài); `align`: nhãn ở lề trái hay phải (tránh chồng nhãn). */
  constructor(private readonly price: number, text: string, color: string, font: string, bg: string, alpha = 1, align: "left" | "right" = "left") {
    const renderer: IPrimitivePaneRenderer = {
      draw: (target) => {
        const y = this.series?.priceToCoordinate(this.price);
        if (y == null) return;
        target.useMediaCoordinateSpace(({ context, mediaSize }) => {
          context.save();
          context.globalAlpha = alpha;
          context.strokeStyle = color;
          context.lineWidth = 1;
          context.setLineDash([4, 4]);
          context.beginPath();
          context.moveTo(0, y);
          context.lineTo(mediaSize.width, y);
          context.stroke();
          context.setLineDash([]);
          context.font = font;
          const w = context.measureText(text).width;
          const x0 = align === "left" ? 4 : Math.max(4, mediaSize.width - w - 12);
          context.globalAlpha = 1;
          context.fillStyle = bg;
          context.fillRect(x0, y - 17, w + 8, 15);
          context.globalAlpha = Math.max(alpha, 0.75);
          context.fillStyle = color;
          context.fillText(text, x0 + 4, y - 6);
          context.restore();
        });
      },
    };
    this.views = [{ zOrder: () => "normal", renderer: () => renderer }];
  }

  attached({ series }: SeriesAttachedParameter<Time>) {
    this.series = series;
  }

  detached() {
    this.series = null;
  }

  paneViews() {
    return this.views;
  }
}

/** Vạch dọc ngăn các phiên ở khung 5D kèm ngày ở mép dưới pane giá. `times`: mốc của nến đầu mỗi phiên (trừ phiên đầu). */
class SessionDividers implements ISeriesPrimitive<Time> {
  private chart: IChartApi | null = null;
  private readonly views: IPrimitivePaneView[];

  constructor(private readonly marks: { time: Time; label: string }[], color: string, text: string, font: string) {
    const renderer: IPrimitivePaneRenderer = {
      draw: (target) => {
        const ts = this.chart?.timeScale();
        if (!ts) return;
        target.useMediaCoordinateSpace(({ context, mediaSize }) => {
          context.save();
          context.font = font;
          for (const m of this.marks) {
            const x = ts.timeToCoordinate(m.time);
            if (x == null) continue;
            // Vạch nằm giữa nến cuối phiên trước và nến đầu phiên sau
            const xx = Math.round(x - ts.options().barSpacing / 2) + 0.5;
            context.strokeStyle = color;
            context.lineWidth = 1;
            context.setLineDash([3, 4]);
            context.beginPath();
            context.moveTo(xx, 0);
            context.lineTo(xx, mediaSize.height);
            context.stroke();
            context.setLineDash([]);
            context.fillStyle = text;
            context.fillText(m.label, xx + 4, mediaSize.height - 6);   // mép dưới: mép trên là dòng số
          }
          context.restore();
        });
      },
    };
    this.views = [{ zOrder: () => "bottom", renderer: () => renderer }];
  }

  attached({ chart }: SeriesAttachedParameter<Time>) {
    this.chart = chart as IChartApi;
  }

  detached() {
    this.chart = null;
  }

  paneViews() {
    return this.views;
  }
}

/** Đường tham chiếu, cao/thấp phiên không rõ giờ: đường giá của series, nhãn nằm trên trục giá nên không đè lên nến. */
function priceLine(series: ISeriesApi<SeriesType>, price: number, color: string, labelText: string, alpha = 1): IPriceLine {
  const hex = alpha < 1 ? Math.round(alpha * 255).toString(16).padStart(2, "0") : "";
  return series.createPriceLine({ price, color: `${color}${hex}`, lineWidth: 1, lineStyle: LineStyle.Dashed,
    axisLabelVisible: true, axisLabelColor: color, axisLabelTextColor: labelText, title: "" });
}

/** `custom`: người dùng đã tự bật tắt đường; chưa thì đường trung bình theo mặc định của khung. */
type Saved = { mode: ChartMode; range: RangeId; off: LineId[]; custom?: boolean };

function loadSaved(): Saved | null {
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Partial<Saved>;
    return {
      mode: s.mode === "overview" ? "overview" : "technical",
      range: RANGES.some((r) => r.id === s.range) ? (s.range as RangeId) : "1Y",
      off: Array.isArray(s.off) ? (s.off.filter((x) => typeof x === "string") as LineId[]) : [],
      custom: s.custom === true,
    };
  } catch {
    return null;
  }
}

/** Đã có cấu hình người dùng lưu chưa (chưa có thì trong phiên mặc định mở khung 1 ngày). */
export function hasSavedChart(): boolean {
  try { return window.localStorage.getItem(STORE_KEY) != null; } catch { return false; }
}

function save(s: Saved) {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(s));
  } catch {
    /* trình duyệt chặn lưu trữ: bỏ qua */
  }
}

function Dot({ color }: { color: string }) {
  return <span aria-hidden="true" className={cx("size-2 shrink-0 rounded-full", color)} />;
}

/** "HH:MM" của phiên `day` -> mốc giây giả UTC (trục thời gian hiển thị đúng giờ Việt Nam). */
function intradayTime(day: string, hhmm: string): UTCTimestamp {
  const [y, m, dd] = day.split("-").map(Number);
  const [h, mi] = hhmm.split(":").map(Number);
  return (Date.UTC(y, m - 1, dd, h, mi) / 1000) as UTCTimestamp;
}

const hhmm = (t: Time) => {
  const d = new Date((t as number) * 1000);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
};

const dayMonth = (t: Time) => {
  const d = new Date((t as number) * 1000);
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

function FiveReadout({ pts, index, complete, requested }: {
  pts: { day: string; t: string; open: number; high: number; low: number; close: number; volume: number }[]; index: number; complete: boolean; requested: number;
}) {
  const p = pts[index];
  if (!p) return <div className="min-h-[42px]" />;
  const prev = index > 0 ? pts[index - 1] : null;
  const chg = prev ? (p.close / prev.close - 1) * 100 : null;
  return (
    <div className="flex min-h-[42px] flex-col gap-1 text-xs text-muted">
      <span className="flex flex-wrap gap-x-3 text-[13px] text-fg-2 tabular-nums">
        <span className="text-fg">{fmtDate(p.day)} · {p.t}</span>
        <span>O <span className="text-fg">{fmtPrice(p.open)}</span></span>
        <span>H <span className="text-fg">{fmtPrice(p.high)}</span></span>
        <span>L <span className="text-fg">{fmtPrice(p.low)}</span></span>
        <span>C <span className="text-fg">{fmtPrice(p.close)}</span></span>
        {chg != null && <span className={chg > 0 ? "text-pos" : chg < 0 ? "text-neg" : "text-ref"}>{fmtPct2(chg)}</span>}
        <span>KL 15 phút <span className="text-fg">{fmtVolume(p.volume)}</span></span>
      </span>
      <span>Nến 15 phút, vạch đứt ngăn các phiên; không vẽ EMA, SMA vì các đường này tính theo phiên ngày.{complete ? "" : ` Nguồn thiếu phiên: có ${new Set(pts.map((x) => x.day)).size}/${requested} phiên, không tự điền.`}</span>
    </div>
  );
}

function Readout({ d, index, off, mode, live, toggle }: {
  d: MarketOverview; index: number; off: ReadonlySet<LineId>; mode: ChartMode; live: LiveBar | null; toggle: (id: LineId) => void;
}) {
  if (live && index >= d.bars.length) {
    const prevC = d.bars.at(-1)?.c ?? null;
    const chg = prevC ? (live.c / prevC - 1) * 100 : null;
    return (
      <div className="flex min-h-[42px] flex-col gap-1 text-xs text-muted">
        <span className="flex flex-wrap gap-x-3 text-[13px] text-fg-2 tabular-nums">
          <span className="text-fg">{fmtDate(live.t)} · trong phiên</span>
          <span>O <span className="text-fg">{fmtPrice(live.o)}</span></span>
          <span>H <span className="text-fg">{fmtPrice(live.h)}</span></span>
          <span>L <span className="text-fg">{fmtPrice(live.l)}</span></span>
          <span>Hiện tại <span className="text-fg">{fmtPrice(live.c)}</span></span>
          {chg != null && <span className={chg > 0 ? "text-pos" : chg < 0 ? "text-neg" : "text-ref"}>{fmtPct2(chg)}</span>}
        </span>
        <span>Nến tạm của phiên đang giao dịch, chốt sau 15:00; chỉ báo tính đến phiên {fmtDate(d.as_of)}.</span>
      </div>
    );
  }
  const b = d.bars[index];
  if (!b) return null;
  const prev = index > 0 ? d.bars[index - 1] : null;
  const chg = prev ? (b.c / prev.c - 1) * 100 : null;
  const num = "text-fg tabular-nums";
  // Chú giải cũng là nút bật tắt đường (cùng màu với đường trên biểu đồ); tắt thì mờ đi, vẫn đọc được tên
  const item = (id: LineId, dot: string, label: string, value: string) => (
    <li>
      <button type="button" aria-pressed={!off.has(id)} onClick={() => toggle(id)} title={off.has(id) ? `Hiện ${label}` : `Ẩn ${label}`}
        className={cx("pointer-events-auto inline-flex cursor-pointer items-center gap-1.5 rounded px-0.5 transition-opacity duration-150 hover:text-fg focus-visible:outline-2 focus-visible:outline-pos", off.has(id) && "opacity-40")}>
        <Dot color={dot} />{label} <span className={num}>{off.has(id) ? "ẩn" : value}</span>
      </button>
    </li>
  );
  return (
    <div className="flex min-h-[42px] flex-col gap-1 text-xs text-muted">
      <span className="flex flex-wrap gap-x-3 text-[13px] text-fg-2 tabular-nums">
        <span className="text-fg">{fmtDate(b.t)}</span>
        <span>O <span className="text-fg">{fmtPrice(b.o)}</span></span>
        <span>H <span className="text-fg">{fmtPrice(b.h)}</span></span>
        <span>L <span className="text-fg">{fmtPrice(b.l)}</span></span>
        <span>C <span className="text-fg">{fmtPrice(b.c)}</span></span>
        {chg != null && <span className={chg > 0 ? "text-pos" : chg < 0 ? "text-neg" : "text-ref"}>{fmtPct2(chg)}</span>}
        <span>KL <span className="text-fg">{fmtVolume(b.v)}</span>{b.vma ? <span className="text-muted"> (×{fmtRatio(b.v / b.vma)} TB{d.volume_ma_period})</span> : null}</span>
      </span>
      {mode === "technical" && (
        <ul aria-label="Chú giải" className="m-0 flex list-none flex-wrap gap-x-4 gap-y-0.5 p-0">
          {item("ema_fast", "bg-market-ema-fast", `EMA${d.ema_periods[0]}`, fmtPrice(b.ema_fast))}
          {item("ema_slow", "bg-market-ema-slow", `EMA${d.ema_periods[1]}`, fmtPrice(b.ema_slow))}
          {item("sma_fast", "bg-ema-fast", `SMA${d.sma_periods[0]}`, fmtPrice(b.sma_fast))}
          {item("sma_slow", "bg-ema-slow", `SMA${d.sma_periods[1]}`, fmtPrice(b.sma_slow))}
        </ul>
      )}
    </div>
  );
}

function IntradayReadout({ card, index, candles }: { card: MarketIndexCard; index: number | null; candles: boolean }) {
  const p = index != null ? card.points[index] : card.points.at(-1);
  if (!p) return <div className="min-h-[42px]" />;
  const chg = card.ref_index ? (p.index / card.ref_index - 1) * 100 : null;
  const first = card.points[0]?.t;
  const o = card.day_ohlc;
  return (
    <div className="flex min-h-[42px] flex-col gap-1 text-xs text-muted">
      <span className="flex flex-wrap gap-x-3 text-[13px] text-fg-2 tabular-nums">
        <span className="text-fg">{p.t} · {fmtDate(card.points_day)}</span>
        {candles && p.open != null && p.high != null && p.low != null ? (
          <span>Khung 5 phút: O <span className="text-fg">{fmtPrice(p.open)}</span> H <span className="text-fg">{fmtPrice(p.high)}</span> L <span className="text-fg">{fmtPrice(p.low)}</span> C <span className="text-fg">{fmtPrice(p.index)}</span></span>
        ) : <span>Đóng cửa 5 phút <span className="text-fg">{fmtPrice(p.index)}</span></span>}
        {chg != null && <span className={chg > 0 ? "text-pos" : chg < 0 ? "text-neg" : "text-ref"}>{fmtPct2(chg)}</span>}
        <span>TC <span className="text-ref">{fmtPrice(card.ref_index)}</span></span>
        {o && <span>Cao phiên <span className="text-fg">{fmtPrice(o.high)}</span></span>}
        {o && <span>Thấp phiên <span className="text-fg">{fmtPrice(o.low)}</span></span>}
        {card.extremes && (!card.extremes.high.t || !card.extremes.low.t) && (
          <span className="text-muted" title="Mức này có trong số của sàn (luồng chỉ số) nhưng không nến phút nào chạm tới, thường là trước 09:15; đường ngang nét đứt trên biểu đồ, không đặt dấu ở giờ đoán.">
            {!card.extremes.low.t ? "Thấp" : "Cao"}{!card.extremes.high.t && !card.extremes.low.t ? ", Cao" : ""} phiên: số của sàn, không rõ giờ (nét đứt)
          </span>
        )}
        <span>KL 5 phút <span className="text-fg">{fmtVolume(p.volume)}</span></span>
      </span>
      <span>
        {first && first > "09:15" ? <span className="text-notice-warn">Dữ liệu từ {first}. </span> : null}
        {candles ? "Nến 5 phút" : "Đường là giá đóng cửa mỗi 5 phút, xanh khi trên tham chiếu, đỏ khi dưới"}; Cao, Thấp phiên là biên độ thật trong phiên (có thể nằm giữa khung){card.source === "realtime" ? "; cập nhật trực tiếp" : "; có thể trễ vài phút"}.
      </span>
    </div>
  );
}

/** Nút Chỉ báo: bật tắt các đường (chỉ đổi phần vẽ, không đổi số liệu). */
function IndicatorMenu({ d, off, toggle, mode }: { d: MarketOverview; off: ReadonlySet<LineId>; toggle: (id: LineId) => void; mode: ChartMode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent) {
        if (e.key !== "Escape") return;
        setOpen(false);
        btnRef.current?.focus();
      } else if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  const tech = mode === "technical";
  const items: { id: LineId; label: string; dot: string; on: boolean }[] = [
    { id: "ema_fast", label: `EMA${d.ema_periods[0]}`, dot: "bg-market-ema-fast", on: tech },
    { id: "ema_slow", label: `EMA${d.ema_periods[1]}`, dot: "bg-market-ema-slow", on: tech },
    { id: "sma_fast", label: `SMA${d.sma_periods[0]}`, dot: "bg-ema-fast", on: tech },
    { id: "sma_slow", label: `SMA${d.sma_periods[1]}`, dot: "bg-ema-slow", on: tech },
    { id: "volume", label: "Khối lượng", dot: "bg-vol", on: true },
    { id: "vma", label: `TB${d.volume_ma_period} khối lượng`, dot: "bg-event", on: tech },
    { id: "ref", label: "Đường tham chiếu", dot: "bg-ref", on: true },
    { id: "marks", label: "Đỉnh, đáy 250 phiên", dot: "bg-fg-2", on: tech },
  ];
  return (
    <div ref={ref} className="relative">
      <button ref={btnRef} type="button" aria-expanded={open} aria-controls="market-indicators" onClick={() => setOpen(!open)}
        className={cx("inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-[13px] font-medium whitespace-nowrap transition-colors duration-150 max-sm:h-11",
          open ? "border-pos/50 bg-pos/10 text-fg" : "border-line-strong text-fg-2 hover:border-muted hover:text-fg")}>
        <SlidersHorizontal aria-hidden="true" className="size-4" />
        Chỉ báo
      </button>
      {open && (
        <div id="market-indicators" role="group" aria-label="Đường hiển thị trên biểu đồ"
          className="absolute top-full right-0 z-30 mt-1.5 flex w-60 flex-col gap-0.5 rounded-xl border border-line-strong bg-raised p-1.5 shadow-lg">
          {items.map((x) => (
            <label key={x.id} className={cx("flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 text-[13px]", x.on ? "cursor-pointer text-fg hover:bg-surface" : "cursor-not-allowed text-faint")}>
              <input type="checkbox" checked={!off.has(x.id)} disabled={!x.on} onChange={() => toggle(x.id)} className="size-4 accent-pos" />
              <Dot color={x.dot} />
              {x.label}
              {!x.on && <span className="ml-auto text-xs">chế độ Kỹ thuật</span>}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

function StripLegend() {
  const item = (cls: string, label: string) => (
    <li className="flex items-center gap-1.5"><span aria-hidden="true" className={cx("h-2 w-3 rounded-[2px]", cls)} />{label}</li>
  );
  return (
    <ul aria-label="Dải xu hướng dưới biểu đồ" className="m-0 flex list-none flex-wrap items-center gap-x-3 gap-y-1 p-0">
      <li className="text-muted">Dải xu hướng:</li>
      {item("bg-pos", "Tăng")}
      {item("bg-vol", "Đi ngang")}
      {item("bg-neg", "Giảm")}
    </ul>
  );
}

type Series = {
  main: ISeriesApi<"Candlestick"> | ISeriesApi<"Area"> | ISeriesApi<"Baseline"> | null;
  lines: Partial<Record<LineId, ISeriesApi<"Line">>>;
  volume: ISeriesApi<"Histogram"> | null;
  markers: ISeriesMarkersPluginApi<Time> | null;
  levels: LevelLine[];
  /** Đường giá có nhãn trên trục (tham chiếu, cao/thấp không rõ giờ) */
  prices: IPriceLine[];
  dividers: SessionDividers | null;
  strip: StageStrip | null;
};
const EMPTY: () => Series = () => ({ main: null, lines: {}, volume: null, markers: null, levels: [], prices: [], dividers: null, strip: null });

export function MarketChart({ data: d, intraday, live, tag, range, onRange, highlight, mode, onMode }: {
  data: MarketOverview;
  intraday: MarketIndexCard | null;
  /** Nến tạm của phiên đang giao dịch; null ngoài giờ hoặc khi phân tích đã có phiên này */
  live: LiveBar | null;
  /** Nhãn phiên dữ liệu cạnh tiêu đề */
  tag?: React.ReactNode;
  range: RangeId;
  onRange: (r: RangeId) => void;
  /** Đường cần làm nổi (bấm vào một điều kiện xu hướng ở bảng bên phải) */
  highlight: LineId | null;
  mode: ChartMode;
  onMode: (m: ChartMode) => void;
}) {
  const shellRef = useRef<HTMLElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<Series>(EMPTY());
  const fittedRef = useRef(false);   // khung trong phiên / 5D: chỉ fitContent một lần sau mỗi lần dựng, không theo từng tick
  const expectedRef = useRef<Span | null>(null);  // khung của nút đang chọn; người dùng zoom / kéo -> bỏ khung cố định
  const gestureRef = useRef(false);
  const zoomedRef = useRef(false);
  const fullRef = useRef(false);
  const rangeRef = useRef(range);
  useEffect(() => { rangeRef.current = range; }, [range]);
  const [zoomed, setZoomed] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const [full, setFull] = useState(false);
  const theme = useTheme();
  const [userOff, setUserOff] = useState<ReadonlySet<LineId>>(() => new Set());
  const [custom, setCustom] = useState(false);
  // Đường đang tắt: lựa chọn của người dùng, hoặc mặc định theo khung khi người dùng chưa tự chỉnh
  const off = custom ? userOff : (defaultOff(range) as ReadonlySet<LineId>);
  const offRef = useRef(off);
  useEffect(() => { offRef.current = off; }, [off]);
  const dRef = useRef(d);
  useEffect(() => { dRef.current = d; }, [d]);
  const liveRef = useRef(live);
  useEffect(() => { liveRef.current = live; }, [live]);
  const extra = live ? 1 : 0;
  const n = d.bars.length + extra;
  const intradayMode = range === "1D";
  // Khung 5D: nến 15 phút của 5 phiên (/api/market/intraday-5d); chưa có hoặc lỗi thì về 5 nến ngày, ghi rõ ở chú thích
  const [five, setFive] = useState<{ data: MarketIntraday5D | null; error: boolean }>({ data: null, error: false });
  const want5 = range === "5D";
  const tick5 = intraday?.updated ?? null;   // thẻ chỉ số làm mới trong phiên -> tải lại 5D (cùng nhịp, không thêm polling)
  useEffect(() => {
    if (!want5) return;
    const ac = new AbortController();
    getMarketIntraday5D(ac.signal).then(
      (v) => setFive({ data: v, error: false }),
      () => { if (!ac.signal.aborted) setFive((x) => ({ data: x.data, error: true })); },
    );
    return () => ac.abort();
  }, [want5, tick5]);
  const fivePts = useMemo(() => (five.data?.sessions ?? []).flatMap((x) => x.points.map((p) => ({ ...p, day: x.day }))), [five.data]);
  const fiveMode = want5 && fivePts.length > 0;
  const timeMode = intradayMode || fiveMode;
  const showVolume = !off.has("volume");

  // Đọc cấu hình đã lưu một lần sau khi gắn (localStorage chỉ có ở trình duyệt)
  const loaded = useRef(false);
  const firstSave = useRef(true);
  useEffect(() => {
    const s = loadSaved();
    loaded.current = true;
    if (!s) return;
    if (s.custom) {
      const next = new Set(s.off);
      offRef.current = next;
      setUserOff(next); // eslint-disable-line react-hooks/set-state-in-effect -- đọc cấu hình đã lưu một lần sau khi gắn
      setCustom(true);
    }
    if (s.mode !== mode) onMode(s.mode);
    if (s.range !== range) onRange(s.range);
    // chỉ chạy lúc gắn
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!loaded.current) return;
    // Lần chạy đầu là giá trị mặc định lúc mở trang: chưa lưu, để lần sau trong phiên vẫn mở khung 1 ngày
    if (firstSave.current) { firstSave.current = false; return; }
    save({ mode, range, off: [...userOff], custom });
  }, [mode, range, userOff, custom]);

  /** Đặt dữ liệu vào các series đang có (không dựng lại biểu đồ). */
  const applyData = useCallback(() => {
    const chart = chartRef.current;
    const s = seriesRef.current;
    const box = boxRef.current;
    if (!chart || !box || !s.main) return;
    const cur = dRef.current;
    const css = getComputedStyle(document.documentElement);
    const color = (name: string) => css.getPropertyValue(`--color-${name}`).trim();
    const fontFamily = getComputedStyle(box).fontFamily;
    for (const lv of s.levels) s.main.detachPrimitive(lv);
    s.levels = [];
    for (const pl of s.prices) s.main.removePriceLine(pl);
    s.prices = [];
    if (s.dividers) { s.main.detachPrimitive(s.dividers); s.dividers = null; }
    const fit = () => { if (!zoomedRef.current && !fittedRef.current) { chart.timeScale().fitContent(); fittedRef.current = true; } };
    if (fiveMode) {
      const t = (p: { day: string; t: string }) => intradayTime(p.day, p.t);
      if (mode === "technical") {
        (s.main as ISeriesApi<"Candlestick">).setData(fivePts.map((p) => ({ time: t(p), open: p.open, high: p.high, low: p.low, close: p.close })));
      } else {
        (s.main as ISeriesApi<"Area">).setData(fivePts.map((p) => ({ time: t(p), value: p.close })));
      }
      s.volume?.setData(fivePts.map((p) => ({ time: t(p), value: p.volume, color: color(p.close >= p.open ? "pos-dim" : "neg-dim") })));
      const days = five.data!.sessions;
      s.dividers = new SessionDividers(days.slice(1).filter((x) => x.points.length).map((x) => ({ time: intradayTime(x.day, x.points[0].t), label: fmtDateShort(x.day) })),
        `${color("muted")}99`, color("muted"), `12px ${fontFamily}`);
      s.main.attachPrimitive(s.dividers);
      s.markers?.setMarkers([]);
      // Tham chiếu của phiên mới nhất (cùng số với thẻ chỉ số)
      const last = days.at(-1)?.day;
      if (intraday?.ref_index != null && intraday.points_day === last && !offRef.current.has("ref")) s.prices.push(priceLine(s.main, intraday.ref_index, color("ref"), color("bg")));
      fit();
      return;
    }
    if (intradayMode) {
      const card = intraday;
      const pts = card?.points ?? [];
      const ex = card?.extremes ?? null;
      const candles = mode === "technical";
      // Trục giá luôn gồm tham chiếu và cao, thấp thật của phiên (cả khi đường đóng cửa 5 phút không chạm tới)
      const keep = [card?.ref_index, ex?.high.value, ex?.low.value].filter((v): v is number => v != null);
      s.main.applyOptions({
        ...(card?.ref_index != null && !candles ? { baseValue: { type: "price" as const, price: card.ref_index } } : {}),
        autoscaleInfoProvider: (orig: () => AutoscaleInfo | null) => {
          const r = orig();
          if (!r?.priceRange || !keep.length) return r;
          return { ...r, priceRange: { minValue: Math.min(r.priceRange.minValue, ...keep), maxValue: Math.max(r.priceRange.maxValue, ...keep) } };
        },
      });
      // Mốc chưa tới của phiên đang chạy là khoảng trống (whitespace): trục thời gian luôn đủ một phiên, không vẽ nối giả
      const last = pts.at(-1)?.t ?? "";
      const future = card && card.session_status === "live" && !card.previous_session ? SESSION_SLOTS.filter((t) => t > last) : [];
      const gap = future.map((t) => ({ time: intradayTime(card!.points_day, t) }));
      if (candles) {
        // Nến 5 phút: mở, cao, thấp, đóng của khung (số đệm cũ thiếu o/h/l thì dùng đóng cửa)
        (s.main as ISeriesApi<"Candlestick">).setData([
          ...pts.map((p) => ({ time: intradayTime(card!.points_day, p.t), open: p.open ?? p.index, high: p.high ?? p.index, low: p.low ?? p.index, close: p.index })),
          ...gap,
        ]);
      } else {
        (s.main as ISeriesApi<"Baseline">).setData([...pts.map((p) => ({ time: intradayTime(card!.points_day, p.t), value: p.index })), ...gap]);
      }
      // Cao, thấp thật của phiên đặt đúng mức giá tại khung 5 phút chạm tới (không lấy cực trị của chuỗi đóng cửa). Mức
      // chỉ có trong số của sàn (không rõ giờ) thì vẽ đường ngang kèm nhãn, không đặt điểm ở giờ đoán.
      const noTime: { value: number; text: string; col: string }[] = [];
      if (s.markers) {
        const ms: SeriesMarker<Time>[] = [];
        if (ex && pts.length) {
          for (const [k, pos, shape, col, name] of [["high", "atPriceTop", "arrowDown", "pos", "Cao"], ["low", "atPriceBottom", "arrowUp", "neg", "Thấp"]] as const) {
            const e = ex[k];
            if (e.t) ms.push({ time: intradayTime(card!.points_day, e.t), position: pos, price: e.value, shape, color: color(col), text: `${name} ${fmtPrice(e.value)}` });
            else noTime.push({ value: e.value, text: `${name} phiên ${fmtPrice(e.value)} · số sàn, không rõ giờ`, col });
          }
        }
        s.markers.setMarkers(ms.sort((a, b) => (a.time as number) - (b.time as number)));
      }
      for (const n of noTime) s.prices.push(priceLine(s.main, n.value, color(n.col), color("bg"), 0.6));
      s.volume?.setData(pts.map((p, i) => ({ time: intradayTime(card!.points_day, p.t), value: p.volume,
        color: color(i > 0 && p.index < pts[i - 1].index ? "neg-dim" : "pos-dim") })));
      if (card?.ref_index != null && !offRef.current.has("ref")) s.prices.push(priceLine(s.main, card.ref_index, color("ref"), color("bg")));
      fit();
      return;
    }
    const bars = cur.bars;
    const lb = liveRef.current && liveRef.current.t > (bars.at(-1)?.t ?? "") ? liveRef.current : null;
    if (mode === "technical") {
      const prov = lb ? [{ time: lb.t as Time, open: lb.o, high: lb.h, low: lb.l, close: lb.c,
        color: `${color(lb.c >= lb.o ? "pos" : "neg")}66`, wickColor: `${color(lb.c >= lb.o ? "pos" : "neg")}99`, borderColor: color(lb.c >= lb.o ? "pos" : "neg") }] : [];
      (s.main as ISeriesApi<"Candlestick">).setData([...bars.map((b) => ({ time: b.t as Time, open: b.o, high: b.h, low: b.l, close: b.c })), ...prov]);
    } else {
      (s.main as ISeriesApi<"Area">).setData([...bars.map((b) => ({ time: b.t as Time, value: b.c })), ...(lb ? [{ time: lb.t as Time, value: lb.c }] : [])]);
    }
    for (const id of ["ema_fast", "ema_slow", "sma_fast", "sma_slow"] as const) {
      s.lines[id]?.setData(bars.flatMap((b) => { const v = b[id]; return v != null ? [{ time: b.t as Time, value: v }] : []; }));
    }
    s.lines.vma?.setData(bars.flatMap((b) => (b.vma ? [{ time: b.t as Time, value: b.vma }] : [])));
    s.volume?.setData(bars.map((b) => ({ time: b.t as Time, value: b.v, color: color(b.c >= b.o ? "pos-dim" : "neg-dim") })));
    // Dải xu hướng: gắn lại theo đoạn mới
    if (s.volume && mode === "technical") {
      if (s.strip) s.volume.detachPrimitive(s.strip);
      const trendColor = { uptrend: color("pos"), downtrend: color("neg"), sideways: color("vol") };
      s.strip = new StageStrip(cur.trend_segments.map((g) => ({ i0: g.i0, i1: g.i1, label: "", color: trendColor[g.kind], alpha: 1 })),
        color("fg"), `600 12px ${fontFamily}`);
      s.volume.attachPrimitive(s.strip);
    }
    // Đỉnh, đáy 250 phiên
    const narrow = box.clientWidth < NARROW_PX;
    if (s.markers) {
      if (mode === "technical" && !offRef.current.has("marks") && bars.length) {
        const dd = cur.drawdown;
        s.markers.setMarkers([
          { time: cur.drawdown.peak_date as Time, position: "aboveBar" as const, shape: "arrowDown" as const, color: color("event"),
            text: narrow ? "Đỉnh" : `Đỉnh ${cur.drawdown.lookback} phiên ${fmtPrice(cur.drawdown.peak)}` },
          ...(dd.trough_date ? [{ time: dd.trough_date as Time, position: "belowBar" as const, shape: "arrowUp" as const, color: color("floor"),
            text: narrow ? "Đáy" : `Đáy ${dd.lookback} phiên ${fmtPrice(dd.trough)}` }] : []),
        ].sort((a, b) => (String(a.time) < String(b.time) ? -1 : 1)));
      } else s.markers.setMarkers([]);
    }
    if (mode === "technical" && cur.trend.kind && cur.trend.sma_fast != null) {
      const lv = new LevelLine(cur.trend.sma_fast, `Mốc đảo chiều SMA${cur.sma_periods[0]} ${fmtPrice(cur.trend.sma_fast)}`, color("fg-2"), `12px ${fontFamily}`, color("surface"));
      s.main.attachPrimitive(lv);
      s.levels.push(lv);
    }
    // Tham chiếu của phiên mới nhất trên biểu đồ: có nến tạm trong phiên thì là đóng cửa phiên cuối của phân tích
    if (!offRef.current.has("ref") && bars.length > (lb ? 0 : 1)) {
      const ref = lb ? bars[bars.length - 1].c : bars[bars.length - 2].c;
      // Khung dài: tham chiếu của một phiên ít ý nghĩa nên nhạt hơn; nhãn ở lề phải để không chồng nhãn mốc SMA bên trái
      const long = !["5D", "1M"].includes(range);
      s.prices.push(priceLine(s.main, ref, color("ref"), color("bg"), long ? 0.45 : 1));
    }
    if (expectedRef.current) {
      expectedRef.current = rangeSpan(range, cur, lb ? 1 : 0);
      chart.timeScale().setVisibleLogicalRange(expectedRef.current);
    }
  }, [intraday, intradayMode, fiveMode, fivePts, five.data, mode, range]);
  const applyRef = useRef(applyData);
  useEffect(() => { applyRef.current = applyData; }, [applyData]);

  // Dựng biểu đồ: chỉ khi đổi giao diện sáng tối, chế độ, khung trong phiên / ngày hoặc bật tắt khối lượng
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const css = getComputedStyle(document.documentElement);
    const color = (name: string) => css.getPropertyValue(`--color-${name}`).trim();
    const fontFamily = getComputedStyle(box).fontFamily;
    const priceFormat = { type: "custom", formatter: fmtPrice, minMove: 0.01 } as const;
    const volumeFormat = { type: "custom", formatter: fmtVolume, minMove: 1 } as const;

    const chart = createChart(box, {
      width: box.clientWidth,
      height: box.clientHeight,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: color("muted"),
        fontFamily,
        fontSize: 12,
        attributionLogo: false,
        panes: { separatorColor: color("line"), separatorHoverColor: color("line-strong") },
      },
      grid: { vertLines: { visible: false }, horzLines: { color: color("grid"), style: LineStyle.Dotted } },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: color("muted"), labelBackgroundColor: color("raised"), style: LineStyle.Dashed },
        horzLine: { color: color("muted"), labelBackgroundColor: color("raised"), style: LineStyle.Dashed },
      },
      rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.16, bottom: 0.06 } },
      timeScale: intradayMode
        ? { borderColor: color("line"), timeVisible: true, secondsVisible: false, rightOffset: 2, tickMarkFormatter: hhmm }
        : fiveMode
          ? { borderColor: color("line"), timeVisible: true, secondsVisible: false, rightOffset: 3, fixLeftEdge: true,
              tickMarkFormatter: (t: Time, type: TickMarkType) => (type <= TickMarkType.DayOfMonth ? dayMonth(t) : hhmm(t)) }
          : { borderColor: color("line"), rightOffset: RIGHT_GAP, minBarSpacing: 0.1, fixLeftEdge: true, tickMarkFormatter: tickLabel },
      localization: { locale: "vi-VN", timeFormatter: (t: Time) => (intradayMode ? hhmm(t) : fiveMode ? `${dayMonth(t)} ${hhmm(t)}` : fmtDate(timeToIso(t))) },
      // Con lăn chỉ zoom, cuộn khi toàn màn hình (bật ở effect theo `full`)
      handleScroll: { vertTouchDrag: false, mouseWheel: false },
      handleScale: { mouseWheel: false },
    });

    const s: Series = EMPTY();
    if (intradayMode && mode === "technical") {
      // Kỹ thuật ở khung 1D: nến 5 phút từ nến phút DNSE
      s.main = chart.addSeries(CandlestickSeries, {
        upColor: color("pos"), downColor: color("neg"), wickUpColor: color("pos"), wickDownColor: color("neg"),
        borderVisible: false, priceLineVisible: false, priceFormat,
      });
      s.markers = createSeriesMarkers(s.main, []);
    } else if (intradayMode) {
      s.main = chart.addSeries(BaselineSeries, {
        topLineColor: color("pos"), topFillColor1: `${color("pos")}38`, topFillColor2: `${color("pos")}05`,
        bottomLineColor: color("neg"), bottomFillColor1: `${color("neg")}05`, bottomFillColor2: `${color("neg")}38`,
        lineWidth: 2, priceLineVisible: false, lastValueVisible: true, priceFormat,
        lastPriceAnimation: LastPriceAnimationMode.OnDataUpdate,   // nhịp sáng ở điểm mới nhất khi có số mới
      });
      s.markers = createSeriesMarkers(s.main, []);
    } else if (fiveMode && mode === "technical") {
      // 5D: nến 15 phút; không vẽ EMA, SMA (các đường này tính theo phiên ngày, không đổi nghĩa sang nến 15 phút)
      s.main = chart.addSeries(CandlestickSeries, {
        upColor: color("pos"), downColor: color("neg"), wickUpColor: color("pos"), wickDownColor: color("neg"),
        borderVisible: false, priceLineVisible: false, priceFormat,
      });
      s.markers = createSeriesMarkers(s.main, []);
    } else if (mode === "technical") {
      s.main = chart.addSeries(CandlestickSeries, {
        upColor: color("pos"), downColor: color("neg"), wickUpColor: color("pos"), wickDownColor: color("neg"),
        borderVisible: false, priceLineVisible: false, priceFormat,
      });
      s.markers = createSeriesMarkers(s.main, []);
      const line = (id: "ema_fast" | "ema_slow" | "sma_fast" | "sma_slow", name: string, lineWidth: 1 | 2) => {
        // Trục giá co giãn theo nến của khung đang xem, không theo đường trung bình (SMA200 xa vùng giá làm nến 5D dẹt)
        s.lines[id] = chart.addSeries(LineSeries, { color: color(name), lineWidth, priceLineVisible: false, lastValueVisible: false,
          crosshairMarkerVisible: false, visible: !offRef.current.has(id), autoscaleInfoProvider: () => null });
      };
      line("ema_fast", "market-ema-fast", 1);
      line("ema_slow", "market-ema-slow", 1);
      line("sma_fast", "ema-fast", 2);
      line("sma_slow", "ema-slow", 2);
    } else {
      s.main = chart.addSeries(AreaSeries, {
        lineColor: color("pos"), topColor: `${color("pos")}2e`, bottomColor: `${color("pos")}00`, lineWidth: 2,
        priceLineVisible: false, lastValueVisible: true, priceFormat,
      });
    }

    if (showVolume) {
      s.volume = chart.addSeries(HistogramSeries, { priceFormat: volumeFormat, priceLineVisible: false, lastValueVisible: false }, 1);
      s.volume.priceScale().applyOptions({ scaleMargins: { top: 0.14, bottom: !timeMode && mode === "technical" ? STRIP_MARGIN : 0 } });
      s.volume.attachPrimitive(new PaneLabel(intradayMode ? "KL 5 phút" : fiveMode ? "KL 15 phút" : "Khối lượng", color("muted"), `12px ${fontFamily}`));
      if (!timeMode && mode === "technical") {
        s.lines.vma = chart.addSeries(LineSeries, { color: color("event"), lineWidth: 1, priceFormat: volumeFormat, priceLineVisible: false,
          lastValueVisible: false, crosshairMarkerVisible: false, visible: !offRef.current.has("vma") }, 1);
      }
      const [pricePane, volumePane] = chart.panes();
      pricePane.setStretchFactor(0.78);
      volumePane?.setStretchFactor(0.22);
    }
    // Khung trong phiên, 5D: dòng số ở góc trên trái cao 2 dòng, chừa lề trên để đỉnh phiên và nhãn "Cao" không nằm dưới nó
    if (timeMode) chart.priceScale("right").applyOptions({ scaleMargins: { top: 0.3, bottom: 0.14 } });   // đáy: chừa nhãn "Thấp" dưới dấu
    seriesRef.current = s;
    chartRef.current = chart;

    chart.timeScale().subscribeVisibleLogicalRangeChange(() => {
      if (gestureRef.current && !zoomedRef.current) {
        expectedRef.current = null;
        zoomedRef.current = true;
        setZoomed(true);
      }
    });
    chart.subscribeCrosshairMove((param) => {
      const i = param.point && param.logical !== undefined ? Math.round(param.logical) : null;
      setHover(i);
    });
    const ro = new ResizeObserver(() => {
      if (!box.clientWidth || !box.clientHeight) return;
      chart.resize(box.clientWidth, box.clientHeight);
      if (expectedRef.current) chart.timeScale().setVisibleLogicalRange(expectedRef.current);
    });
    ro.observe(box);
    // Cử chỉ của người dùng: kéo (từ lúc nhấn tới lúc thả) hoặc con lăn khi toàn màn hình (hết sau 250ms không lăn)
    let wheelTimer = 0;
    const down = () => { gestureRef.current = true; };
    // Biểu đồ báo đổi khung ở khung hình kế tiếp: giữ cờ thêm một lúc sau khi thả chuột
    let upTimer = 0;
    const up = () => { window.clearTimeout(upTimer); upTimer = window.setTimeout(() => { gestureRef.current = false; }, 300); };
    const wheel = () => {
      if (!fullRef.current) return;
      gestureRef.current = true;
      window.clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(() => { gestureRef.current = false; }, 250);
    };
    box.addEventListener("pointerdown", down, { capture: true, passive: true });
    box.addEventListener("touchstart", down, { capture: true, passive: true });
    box.addEventListener("wheel", wheel, { capture: true, passive: true });
    window.addEventListener("pointerup", up, { passive: true });
    window.addEventListener("touchend", up, { passive: true });
    chart.applyOptions({ handleScroll: { mouseWheel: fullRef.current }, handleScale: { mouseWheel: fullRef.current } });
    // Dựng lại (đổi giao diện, chế độ): đặt lại khung đang chọn rồi nạp dữ liệu ngay
    zoomedRef.current = false;
    fittedRef.current = false;
    expectedRef.current = timeMode ? null : rangeSpan(rangeRef.current, dRef.current, liveRef.current ? 1 : 0);
    applyRef.current();
    let alive = true;
    document.fonts?.ready.then(() => { if (alive) chart.applyOptions({ layout: { fontFamily } }); });

    return () => {
      alive = false;
      window.clearTimeout(wheelTimer);
      window.clearTimeout(upTimer);
      box.removeEventListener("pointerdown", down, { capture: true });
      box.removeEventListener("touchstart", down, { capture: true });
      box.removeEventListener("wheel", wheel, { capture: true });
      window.removeEventListener("pointerup", up);
      window.removeEventListener("touchend", up);
      ro.disconnect();
      chartRef.current = null;
      seriesRef.current = EMPTY();
      chart.remove();
    };
  }, [theme, mode, intradayMode, fiveMode, timeMode, showVolume]);

  // Khung thời gian: đặt khung nhìn khi đổi nút (không chạy lại khi chỉ có số mới)
  useEffect(() => {
    gestureRef.current = false;
    zoomedRef.current = false;
    setZoomed(false); // eslint-disable-line react-hooks/set-state-in-effect -- khung mới do cha đổi: bỏ trạng thái đã zoom
    fittedRef.current = false;
    if (timeMode) {
      expectedRef.current = null;
      return;
    }
    expectedRef.current = rangeSpan(range, dRef.current, liveRef.current ? 1 : 0);
  }, [range, intradayMode, timeMode, theme, mode, showVolume]);

  // Số liệu: thay dữ liệu series mỗi khi có bản mới
  useEffect(() => {
    applyData();
  }, [applyData, d, off, live]);

  // Làm nổi đường được chọn ở bảng xu hướng
  useEffect(() => {
    const lines = seriesRef.current.lines;
    for (const id of ["ema_fast", "ema_slow", "sma_fast", "sma_slow"] as const) {
      const base = id.startsWith("ema") ? 1 : 2;
      lines[id]?.applyOptions({ lineWidth: (highlight === id ? 4 : base) as 1 | 2 | 3 | 4, visible: highlight === id || !off.has(id) });
    }
  }, [highlight, off, mode, theme, intradayMode, fiveMode, showVolume]);

  // Toàn màn hình: bật con lăn chuột để zoom, cuộn
  useEffect(() => {
    fullRef.current = full;
    chartRef.current?.applyOptions({ handleScroll: { mouseWheel: full }, handleScale: { mouseWheel: full } });
  }, [full]);
  // Trình duyệt từ chối Fullscreen API (khung nhúng, chính sách) thì phóng biểu đồ phủ kín cửa sổ, Esc để thoát
  const [overlay, setOverlay] = useState(false);
  useEffect(() => {
    const onChange = () => {
      const on = document.fullscreenElement === shellRef.current;
      if (on) setOverlay(false);
      setFull(on);
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  useEffect(() => {
    if (!overlay) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOverlay(false); setFull(false); } };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [overlay]);
  const toggleFull = () => {
    const el = shellRef.current;
    if (!el) return;
    if (overlay) { setOverlay(false); setFull(false); return; }
    if (document.fullscreenElement) { void document.exitFullscreen(); return; }
    const fallback = () => { setOverlay(true); setFull(true); };
    if (!el.requestFullscreen) { fallback(); return; }
    // Có trình duyệt nhúng giữ yêu cầu mà không trả lời: quá 400ms chưa vào toàn màn hình thì dùng phương án dự phòng
    const timer = window.setTimeout(() => { if (!document.fullscreenElement) fallback(); }, 400);
    el.requestFullscreen().then(() => window.clearTimeout(timer), () => { window.clearTimeout(timer); fallback(); });
  };

  function toggleLine(id: LineId) {
    const next = new Set(off);   // lần chỉnh đầu bắt đầu từ mặc định của khung đang xem
    if (next.has(id)) next.delete(id); else next.add(id);
    offRef.current = next;
    setUserOff(next);
    setCustom(true);
    const l = seriesRef.current.lines[id];
    l?.applyOptions({ visible: !next.has(id) });
  }

  function resetZoom() {
    const chart = chartRef.current;
    if (!chart) return;
    gestureRef.current = false;
    zoomedRef.current = false;
    setZoomed(false);
    chart.priceScale("right").applyOptions({ autoScale: true });
    if (timeMode) { chart.timeScale().fitContent(); return; }
    expectedRef.current = rangeSpan(range, d, extra);
    chart.timeScale().setVisibleLogicalRange(expectedRef.current);
  }

  const pickRange = (r: RangeId) => {
    if (r === range && zoomed) { resetZoom(); return; }
    onRange(r);
  };
  const hoverBar = hover != null && hover >= 0 && hover < n ? hover : n - 1;
  const label = intradayMode
    ? `Đường điểm VN-Index trong phiên ${fmtDate(intraday?.points_day)}, mỗi 5 phút, tham chiếu ${fmtPrice(intraday?.ref_index)}.`
    : fiveMode ? `VN-Index ${five.data!.sessions.length} phiên gần nhất, nến 15 phút, từ ${fmtDate(five.data!.sessions[0].day)} tới ${fmtDate(five.data!.sessions.at(-1)!.day)}.`
    : `Biểu đồ ${mode === "technical" ? "nến" : "đường"} ${d.symbol}, ${n} phiên. Đóng cửa phiên cuối ${fmtPrice(d.close)} ngày ${fmtDate(d.as_of)}.`;
  const btn = "inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-line-strong px-2.5 text-[13px] text-fg-2 transition-colors duration-150 hover:border-muted hover:text-fg max-sm:h-11";

  return (
    <section ref={shellRef} aria-labelledby="market-chart-h"
      className={cx("flex min-w-0 flex-col gap-2.5 rounded-xl border border-line bg-surface p-4", full && "h-screen rounded-none border-0 bg-bg p-4", overlay && "fixed inset-0 z-[60] h-dvh")}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto flex min-w-0 flex-wrap items-center gap-2.5">
          <h2 id="market-chart-h" className="m-0 text-base font-semibold">Biểu đồ VN-Index</h2>
          {tag}
        </div>
        <div role="radiogroup" aria-label="Chế độ biểu đồ" className="inline-flex rounded-lg border border-line-strong p-0.5">
          {([["overview", "Tổng quan", ChartSpline], ["technical", "Kỹ thuật", ChartCandlestick]] as const).map(([id, text, Icon]) => (
            <button key={id} type="button" role="radio" aria-checked={mode === id} onClick={() => onMode(id)}
              className={cx("inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-[13px] transition-colors duration-150 max-sm:h-10",
                mode === id ? "bg-raised font-semibold text-fg" : "text-muted hover:text-fg")}>
              <Icon aria-hidden="true" className="size-4" />{text}
            </button>
          ))}
        </div>
        <IndicatorMenu d={d} off={off} toggle={toggleLine} mode={mode} />
        <button type="button" onClick={resetZoom} disabled={!zoomed} title="Về khung đang chọn" aria-label="Đặt lại mức zoom"
          className={cx(btn, "disabled:cursor-default disabled:opacity-40 disabled:hover:border-line-strong disabled:hover:text-fg-2")}>
          <RotateCcw aria-hidden="true" className="size-4" />
        </button>
        <button type="button" onClick={toggleFull} aria-pressed={full} aria-label={full ? "Thoát toàn màn hình" : "Xem toàn màn hình"} title={full ? "Thoát toàn màn hình (Esc)" : "Toàn màn hình"} className={btn}>
          {full ? <Minimize2 aria-hidden="true" className="size-4" /> : <Maximize2 aria-hidden="true" className="size-4" />}
        </button>
      </div>
      <div role="group" aria-label="Khung thời gian" className="-mx-1 flex items-center gap-1 overflow-x-auto px-1 no-scrollbar">
        {RANGES.map((o) => {
          const on = range === o.id && !zoomed;
          return (
            <button key={o.id} type="button" aria-pressed={on} title={range === o.id && zoomed ? `Về khung ${o.title}` : o.title} onClick={() => pickRange(o.id)}
              className={cx("h-8 shrink-0 cursor-pointer rounded-md px-2.5 text-[13px] tabular-nums transition-colors duration-150 max-sm:h-10",
                on ? "bg-pos/15 font-semibold text-pos" : range === o.id ? "text-fg-2 ring-1 ring-line-strong ring-inset hover:bg-raised" : "text-muted hover:bg-raised hover:text-fg")}>
              {RANGE_LABEL[o.id]}
            </button>
          );
        })}
        {zoomed && (
          <span className="ml-1 inline-flex h-7 shrink-0 items-center rounded-md bg-raised px-2 text-xs font-medium text-fg-2" role="status">
            Tùy chỉnh
          </span>
        )}
        {!full && <span className="ml-auto hidden shrink-0 pl-2 text-xs text-muted wide:inline">Kéo để xem; zoom bằng con lăn khi toàn màn hình</span>}
      </div>
      <div className="relative min-h-0 flex-1">
        {/* Dòng số của phiên đang trỏ: màn rộng đặt ở góc trên trái của biểu đồ (như các nền tảng biểu đồ) để dành chỗ cho biểu đồ */}
        <div className="wide:pointer-events-none wide:absolute wide:top-0 wide:left-0 wide:z-10 wide:max-w-[calc(100%-96px)] wide:rounded-br-lg wide:bg-surface/80 wide:pr-2 wide:pb-1">
          {intradayMode
            ? intraday ? <IntradayReadout card={intraday} candles={mode === "technical"} index={hover != null && hover >= 0 && hover < intraday.points.length ? hover : null} /> : <div className="min-h-[42px]" />
            : fiveMode ? <FiveReadout pts={fivePts} index={hover != null && hover >= 0 && hover < fivePts.length ? hover : fivePts.length - 1} complete={five.data!.complete} requested={five.data!.requested} />
            : <Readout d={d} index={hoverBar} off={off} mode={mode} live={live} toggle={toggleLine} />}
        </div>
        <div ref={boxRef} role="img" aria-label={label}
          className={cx("relative w-full overflow-hidden", full ? "h-full" : "h-[340px] sm:max-wide:h-[400px] wide:h-[440px] min-[1600px]:h-[520px]")} />
        {intradayMode && !intraday?.points.length && (
          <div className="absolute inset-0 grid place-items-center">
            <p className="m-0 max-w-sm text-center text-sm text-muted">
              {intraday ? "Chưa có điểm trong phiên: số liệu xuất hiện sau khi phiên mở cửa lúc 9:00." : "Không tải được đường điểm trong phiên. Bấm Làm mới ở đầu trang để thử lại, hoặc chọn khung khác."}
            </p>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        {!timeMode && mode === "technical" && showVolume && <StripLegend />}
        {want5 && !fiveMode && <span>{five.error ? "Không tải được nến 15 phút của 5 phiên: đang hiện 5 nến ngày." : "Đang tải nến 15 phút, tạm hiện 5 nến ngày."}</span>}
        {live && !timeMode && <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-2.5 w-2 rounded-[2px] border border-pos bg-pos/40" />Nến nhạt: phiên đang giao dịch, tạm tính</span>}
        <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer" className="text-faint hover:text-fg-2 sm:ml-auto">
          Biểu đồ: TradingView Lightweight Charts
        </a>
      </div>
    </section>
  );
}
