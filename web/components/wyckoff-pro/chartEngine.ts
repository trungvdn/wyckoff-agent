// Vòng đời của biểu đồ trang Phương pháp Wyckoff (Lightweight Charts), tách khỏi React. Biểu đồ dựng một lần khi gắn vào
// trang (`createProChart`); đổi mã, khung, lớp vẽ, giao diện chỉ cập nhật trên biểu đồ đang có. `resizeChart`, `watchCanvas`
// giữ canvas không bao giờ trống: đổi cỡ thì vẽ ngay, mất bộ nhớ GPU thì vẽ lại.
import {
  CandlestickSeries, ColorType, createSeriesMarkers, CrosshairMode, HistogramSeries, LineSeries, LineStyle, createChart,
  type AutoscaleInfo, type CandlestickData, type HistogramData, type IChartApi, type ISeriesApi, type ISeriesMarkersPluginApi, type Time,
} from "lightweight-charts";
import { timeToIso } from "@/components/dashboard/chartTime";
import { fmtDate, fmtDateShort, fmtDec1, fmtInt, fmtPct2, fmtPrice, fmtVolume, fmtWeight } from "@/lib/format";
import type { Lane, LaneShare } from "@/lib/proLayout";
import type { Analysis, IndicatorSeries, IndicatorValues, LtsrLevel, LtsrPattern, ProScenario } from "@/lib/types";
import { colorsOf, indicatorId, type Indicator } from "@/lib/chartIndicators";
import { boxRange, structurePhases } from "@/lib/structurePhases";
import type { Drawing, DrawKind, DrawPoint } from "@/lib/drawings";
import { barIndexOf, isPhase, PATTERN_COLOR, patternMarks, phaseColor, toneOf, VOLUME_MARK_COLOR, type Live, type ProLayers, type Span } from "@/lib/wyckoffPro";
import { AxisLayer, DrawingLayer, FocusBand, ForecastZone, LaneFrame, LevelBands, type EventMark, type LabelsSpec, NotesLayer, PaneLabels, PatternLines, PhaseRibbon, PriceZone, ProfileBars, RIBBON_BOTTOM, VolumeMarks, VolumeTitle } from "./chartLayers";

export const RIGHT_GAP = 3;          // số ô trống bên phải nến cuối khi không vẽ kịch bản
const FORECAST_SHARE = 0.255;        // vùng Dự đoán chiếm 25,5% bề ngang như mockup
const FORECAST_MIN_PX = 76;           // vừa đủ nhãn hai đường minh họa trên điện thoại
const NARROW_PX = 560;
const VOLUME_PX = 96;
const VOLUME_SHARE = 0.22;
const LANE_PX = [VOLUME_PX, 82, 74];   // chiều cao mỗi pane phụ khi đang bật 0, 1, 2 làn RSI, MACD
const LANES_SHARE = 0.5;              // các pane phụ chiếm nhiều nhất chừng này, còn lại là vùng nến
const LANE_MIN_PX = 44;                // kéo mép thì làn không thấp hơn chừng này
const PRICE_MIN_PX = 110;             // và vùng nến không thấp hơn chừng này
const LANE_TITLE = 0.27;              // phần trên của làn dành cho tên và số
const RSI_LEVELS = [30, 70];
const RSI_VIEW = [10, 90];            // khoảng RSI luôn hiện; vượt ra ngoài thì nới theo dữ liệu
const TIME_AXIS_PX = 28;
const PRICE_AXIS_PX = 62;             // giữ một bề rộng để đổi mã, đổi khung vùng nến không xê dịch; giá dài hơn (chỉ số) thì tự rộng ra
const VOLUME_FORMAT = { type: "custom", formatter: fmtVolume, minMove: 1 } as const;

interface LaneData<T> { params: number[]; data: T | null }

export interface ProChartHandle {
  box: HTMLElement;
  /** Bề ngang khung ở lần vẽ gần nhất: khung đang ẩn (màn hẹp mở phần khác) thì đo được 0px */
  width: number;
  chart: IChartApi;
  candles: ISeriesApi<"Candlestick">;
  volume: ISeriesApi<"Histogram"> | null;
  volumeMa: ISeriesApi<"Line"> | null;
  volumeTitle: VolumeTitle | null;
  volumeMarks: VolumeMarks | null;
  rsi: { line: ISeriesApi<"Line">; frame: LaneFrame } | null;
  macd: { hist: ISeriesApi<"Histogram">; line: ISeriesApi<"Line">; signal: ISeriesApi<"Line">; frame: LaneFrame } | null;
  /** Đường trên giá theo mã chỉ báo: SMA một đường, EMA hai đường kèm dấu chấm điểm cắt, Bollinger ba đường */
  overlays: Map<string, { lines: ISeriesApi<"Line">[]; dots: ISeriesMarkersPluginApi<Time> | null }>;
  /** Số của hai làn dưới, để ghi tên làn theo nến đang rê */
  lanes: { rsi?: LaneData<{ values: IndicatorValues }>; macd?: LaneData<{ macd: IndicatorValues; signal: IndicatorValues; hist: IndicatorValues }> };
  /** Nến đã đóng, để trả lại khi tắt giá trực tiếp */
  base: { candles: CandlestickData<Time>[]; volume: HistogramData<Time>[] };
  up: string;
  down: string;
  liveColor: string;
  hollow: string;
  applied: boolean;                    // đang có nến trực tiếp trên biểu đồ
  layers: ProLayers;
  /** Chiều cao làn người dùng đã kéo, theo tỷ lệ chiều cao vẽ; chưa kéo thì không có */
  laneShare: LaneShare;
  /** Chiều cao đang dùng của từng pane phụ (px) */
  laneHeights: Partial<Record<Lane | "volume", number>>;
  axis: AxisLayer;
  ribbon: PhaseRibbon;
  zone: PriceZone;
  profile: ProfileBars;
  labels: PaneLabels;
  focus: FocusBand;
  bands: LevelBands;
  pattern: PatternLines;
  /** Nhãn và mức giá của hai nguồn (Wyckoff, mẫu hình LTSR), ghép lại ở `syncLabels` để cùng xếp chỗ */
  marks: { wyckoff: EventMark[]; pattern: EventMark[] };
  levels: { bands: LabelsSpec["levels"]; pattern: LabelsSpec["levels"] };
  drawings: DrawingLayer;
  notes: NotesLayer;
  forecast: ForecastZone;
  forecastVolume: ForecastZone | null;
}

/** Cỡ chữ hai trục. */
const axisSize = (narrow: boolean) => (narrow ? 11 : 12);

/** Màu, font đọc từ biến CSS của khung nên theo bộ màu của trang và giao diện Sáng, Tối. */
function paletteOf(c: Pick<ProChartHandle, "box" | "width">) {
  const css = getComputedStyle(c.box);
  return {
    color: (name: string) => css.getPropertyValue(`--color-${name}`).trim(), fontFamily: css.fontFamily, narrow: c.width < NARROW_PX,
    /** Chữ số trên trục giá, trục ngày, nét vẽ */
    figures: `${css.getPropertyValue("--font-plex-mono").trim() || "ui-monospace"}, ${css.fontFamily}`,
  };
}

/** Thêm độ mờ cho màu #RRGGBB của token (thư viện nhận chuỗi màu, không nhận độ mờ riêng). */
const fade = (hex: string, alpha: number) => (/^#[0-9a-f]{6}$/i.test(hex) ? `${hex}${Math.round(alpha * 255).toString(16).padStart(2, "0")}` : hex);

export function createProChart(box: HTMLElement): ProChartHandle {
  const chart = createChart(box, {
    width: box.clientWidth,
    height: box.clientHeight,
    grid: { vertLines: { visible: false }, horzLines: { visible: false } },      // lưới ngang vẽ ở AxisLayer, cùng vạch với chữ trên trục
    crosshair: { mode: CrosshairMode.Normal },
    rightPriceScale: { borderVisible: false, minimumWidth: PRICE_AXIS_PX, entireTextOnly: true },
    timeScale: { borderVisible: false, rightOffset: RIGHT_GAP, minBarSpacing: 0.1, fixLeftEdge: true, tickMarkFormatter: () => "" },   // ngày do AxisLayer ghi
    localization: { locale: "vi-VN", timeFormatter: (t: Time) => fmtDate(timeToIso(t)) },
    handleScroll: { vertTouchDrag: false },   // vuốt dọc trên điện thoại vẫn cuộn trang
  });
  const candles = chart.addSeries(CandlestickSeries, {
    borderVisible: true,
    priceLineStyle: LineStyle.Dashed,
    priceLineWidth: 1,
    lastValueVisible: false,      // thẻ giá hiện tại do AxisLayer vẽ, để các thẻ khác tránh nó
    priceFormat: { type: "custom", formatter: fmtPrice, minMove: 0.01 },
  });
  candles.priceScale().applyOptions({ textColor: "transparent" });       // chữ trên trục giá do AxisLayer vẽ; trục vẫn tự tính bề rộng
  const c: ProChartHandle = {
    box, width: box.clientWidth, chart, candles, volume: null, volumeMa: null, volumeTitle: null, volumeMarks: null, rsi: null, macd: null, overlays: new Map(), lanes: {}, laneShare: {}, laneHeights: {}, base: { candles: [], volume: [] }, up: "", down: "", liveColor: "", hollow: "", applied: false,
    layers: { range: true, events: true, volume: true, phase: true, pattern: false },
    pattern: new PatternLines(), marks: { wyckoff: [], pattern: [] }, levels: { bands: [], pattern: [] },
    axis: new AxisLayer(), ribbon: new PhaseRibbon(), zone: new PriceZone(), profile: new ProfileBars(), focus: new FocusBand(), bands: new LevelBands(), forecast: new ForecastZone("price"), labels: new PaneLabels(), drawings: new DrawingLayer(), notes: new NotesLayer(),
    forecastVolume: null,
  };
  for (const p of [c.axis, c.zone, c.profile, c.focus, c.bands, c.pattern, c.ribbon, c.forecast, c.labels, c.drawings, c.notes]) candles.attachPrimitive(p);
  return c;
}

/** Màu của khung theo giao diện rồi nạp nến đã đóng. */
export function applyData(c: ProChartHandle, d: Analysis): void {
  const { color, figures, fontFamily, narrow } = paletteOf(c);
  const font = axisSize(narrow);
  const cross = { color: color("muted"), style: LineStyle.Dashed, labelBackgroundColor: color("line-strong") };
  c.chart.applyOptions({
    layout: {
      background: { type: ColorType.Solid, color: color("surface") }, textColor: color("muted"), fontFamily: figures, fontSize: font,
      attributionLogo: false, panes: { separatorColor: color("line"), separatorHoverColor: color("line-strong"), enableResize: false },
    },
    crosshair: { vertLine: cross, horzLine: cross },
  });
  const up = color("pos"), down = color("neg");
  const last = d.bars[d.bars.length - 1];
  c.candles.applyOptions({
    upColor: up, wickUpColor: up, borderUpColor: up, downColor: down, wickDownColor: down, borderDownColor: down,
    priceLineColor: last && last.c < last.o ? down : up,
  });
  c.up = up;
  c.down = down;
  c.liveColor = color("live");
  c.hollow = color("surface");
  c.base.candles = d.bars.map((b) => ({ time: b.t as Time, open: b.o, high: b.h, low: b.l, close: b.c }));
  c.candles.setData(c.base.candles);
  c.applied = false;
  c.axis.patch({ ink: color("muted"), grid: color("grid"), surface: color("surface"), onTag: color("bg"), font, family: figures, weekly: d.timeframe === "1W" });
  c.labels.patch({ family: fontFamily, bg: color("pro-chip"), surface: color("surface"), border: color("line-strong") });
  setNow(c, d, null);
}

/** Nến và giá hiện tại dùng để đặt nhãn: nến đang khớp (nếu có) cũng là vật cản, giá hiện tại có thẻ trên trục. */
export function setNow(c: ProChartHandle, d: Analysis, live: Live | null): void {
  const bars = live ? [...d.bars.slice(0, live.index), live.bar] : d.bars;
  const last = bars[bars.length - 1];
  c.labels.patch({ bars });
  c.axis.patch({
    days: live && live.index === d.bars.length ? [...d.bars.map((b) => b.t), live.time] : d.bars.map((b) => b.t),
    now: last ? { price: last.c, rank: 0, color: last.c < last.o ? c.down : c.up } : null,
  });
}

/** Đổi mã, khung: trục giá về tự co (người dùng có thể đã kéo trục ở mã trước). */
export function resetPriceScale(c: ProChartHandle): void {
  c.candles.priceScale().applyOptions({ autoScale: true });
  for (const s of [c.volume, c.rsi?.line, c.macd?.hist]) s?.priceScale().applyOptions({ autoScale: true });
}

export function applyVolume(c: ProChartHandle, d: Analysis, on: boolean): void {
  c.layers = { ...c.layers, volume: on };
  if (!on) {
    if (c.volume) c.chart.removeSeries(c.volume);
    if (c.volumeMa) c.chart.removeSeries(c.volumeMa);
    c.volume = c.volumeMa = c.volumeTitle = c.volumeMarks = c.forecastVolume = null;
    c.base.volume = [];
    layoutPanes(c);
    return;
  }
  const { color, fontFamily } = paletteOf(c);
  if (!c.volume) {
    c.volume = c.chart.addSeries(HistogramSeries, { priceFormat: VOLUME_FORMAT, priceLineVisible: false, lastValueVisible: false }, c.chart.panes().length);
    c.volume.getPane().moveTo(1);       // luôn ngay dưới vùng giá, trên làn RSI, MACD
    c.volume.priceScale().applyOptions({ scaleMargins: { top: 0.38, bottom: 0 } });
    c.forecastVolume = new ForecastZone("volume");
    c.volume.attachPrimitive(c.forecastVolume);
    c.volumeMa = c.chart.addSeries(LineSeries, { lineWidth: 1, priceFormat: VOLUME_FORMAT, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }, 1);
    c.volumeTitle = new VolumeTitle();
    c.volume.attachPrimitive(c.volumeTitle);
    c.volumeMarks = new VolumeMarks(() => c.labels.interactive);
    c.volume.attachPrimitive(c.volumeMarks);
  }
  c.volumeTitle!.set({ avg: d.pro.avg_label, font: fontFamily, fg: color("fg-2"), gold: color("pro-support") });
  c.volumeMarks!.set({
    marks: (d.volume_marks?.marks ?? []).map((m) => ({ i: m.i, kind: m.kind, volume: d.bars[m.i].v, color: color(VOLUME_MARK_COLOR[m.kind]) })), halo: color("surface"),
  });
  const up = fade(color("pos"), 0.6), down = fade(color("neg"), 0.6);
  c.base.volume = d.bars.map((b) => ({ time: b.t as Time, value: b.v, color: b.c < b.o ? down : up }));
  c.volume.setData(c.base.volume);
  c.volumeMa!.applyOptions({ color: color("pro-support") });
  c.volumeMa!.setData(d.bars.flatMap((b) => (b.vma ? [{ time: b.t as Time, value: b.vma }] : [])));
  layoutPanes(c);
}

const QUIET = { priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false } as const;
const RSI_FORMAT = { type: "custom", formatter: fmtDec1, minMove: 0.1 } as const;
const MACD_FORMAT = { type: "custom", formatter: fmtPct2, minMove: 0.01 } as const;

/** Đường trên giá và làn RSI, MACD dưới khối lượng theo lựa chọn ở hộp Chỉ báo: chỉ để đối chiếu, số lấy nguyên từ server.
 *  Làn được chọn thì có chỗ ngay, số về sau điền vào, để vùng nến không nhảy. */
export function applyIndicators(c: ProChartHandle, d: Analysis, items: Indicator[], series: IndicatorSeries): void {
  const { color } = paletteOf(c);
  const points = (xs: IndicatorValues) => xs.flatMap((value, i) => (value === null || !d.bars[i] ? [] : [{ time: d.bars[i].t as Time, value }]));
  const price = { type: "custom", formatter: fmtPrice, minMove: 0.01 } as const;

  const wanted = new Map(items.flatMap((x) => (x.kind === "rsi" || x.kind === "macd" || x.kind === "vp" ? [] : [[indicatorId(x), x] as const])));
  for (const [id, { lines, dots }] of c.overlays) {
    if (wanted.has(id) && series[id]) continue;
    dots?.detach();
    for (const line of lines) c.chart.removeSeries(line);
    c.overlays.delete(id);
  }
  for (const [id, x] of wanted) {
    const s = series[id];
    if (!s) continue;
    const values = "values" in s ? [s.values] : "upper" in s ? [s.upper, s.mid, s.lower] : "fast" in s ? [s.fast, s.slow] : [];
    let drawn = c.overlays.get(id);
    if (!drawn) {
      const lines = values.map(() => c.chart.addSeries(LineSeries, { ...QUIET, lineWidth: 1, priceFormat: price }, 0));
      c.overlays.set(id, drawn = { lines, dots: "fast" in s ? createSeriesMarkers(lines[1], []) : null });
    }
    const colors = colorsOf(x.kind, x.color);
    drawn.lines.forEach((line, k) => {
      line.applyOptions({ color: color(`ind-${colors[k] ?? x.color}`), lineStyle: x.kind === "bb" && k === 1 ? LineStyle.Dashed : LineStyle.Solid });
      line.setData(points(values[k]));
    });
    if ("fast" in s) drawn.dots?.setMarkers(s.cross.flatMap((m) => (d.bars[m.i] ? [{
      time: d.bars[m.i].t as Time, position: "atPriceMiddle" as const, price: m.price, shape: "circle" as const, color: color(m.up ? "pos" : "neg"), size: 1,
    }] : [])));
  }

  const vp = items.find((x) => x.kind === "vp");
  const p = vp ? series[indicatorId(vp)] : undefined;
  c.profile.set(p && "rows" in p ? {
    rows: p.rows, start: p.start, poc: p.poc, valueLow: p.value_low, valueHigh: p.value_high,
    inside: color("pro-blue"), outside: color("muted"), line: color("pro"),
  } : null);

  const chosen = (kind: "rsi" | "macd") => items.find((x) => x.kind === kind);
  const rsi = chosen("rsi"), macd = chosen("macd");
  const oscillator = (x: Indicator | undefined) => (x ? series[indicatorId(x)] : undefined);
  const r = oscillator(rsi), m = oscillator(macd);
  c.lanes = {
    ...(rsi && { rsi: { params: rsi.params, data: r && "values" in r ? r : null } }),
    ...(macd && { macd: { params: macd.params, data: m && "macd" in m ? m : null } }),
  };
  if (c.rsi && !rsi) {
    c.chart.removeSeries(c.rsi.line);
    c.rsi = null;
  }
  if (c.macd && !macd) {
    for (const s of [c.macd.hist, c.macd.line, c.macd.signal]) c.chart.removeSeries(s);
    c.macd = null;
  }
  const margins = { scaleMargins: { top: LANE_TITLE, bottom: 0.06 }, textColor: "transparent" };
  if (rsi) {
    if (!c.rsi) {
      const series = c.chart.addSeries(LineSeries, {
        ...QUIET, lineWidth: 2, priceFormat: RSI_FORMAT,
        autoscaleInfoProvider: (original: () => AutoscaleInfo | null) => {
          const r = original()?.priceRange;
          return { priceRange: { minValue: Math.min(RSI_VIEW[0], r?.minValue ?? RSI_VIEW[0]), maxValue: Math.max(RSI_VIEW[1], r?.maxValue ?? RSI_VIEW[1]) } };
        },
      }, c.chart.panes().length);
      series.priceScale().applyOptions(margins);
      series.getPane().moveTo(c.volume ? 2 : 1);
      c.rsi = { line: series, frame: new LaneFrame() };
      series.attachPrimitive(c.rsi.frame);
    }
    c.rsi.line.applyOptions({ color: color("market-osc") });
    c.rsi.line.setData(points(c.lanes.rsi?.data?.values ?? []));
  }
  if (macd) {
    if (!c.macd) {
      const pane = c.chart.panes().length;
      // Mốc 0 luôn ở giữa làn
      const autoscaleInfoProvider = (original: () => AutoscaleInfo | null) => {
        const r = original()?.priceRange;
        if (!r) return null;
        const top = Math.max(Math.abs(r.minValue), Math.abs(r.maxValue), 0.01);
        return { priceRange: { minValue: -top, maxValue: top } };
      };
      const hist = c.chart.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: false, priceFormat: MACD_FORMAT, autoscaleInfoProvider }, pane);
      const main = c.chart.addSeries(LineSeries, { ...QUIET, lineWidth: 2, priceFormat: MACD_FORMAT, autoscaleInfoProvider }, pane);
      const signal = c.chart.addSeries(LineSeries, { ...QUIET, lineWidth: 1, lineStyle: LineStyle.Dashed, priceFormat: MACD_FORMAT, autoscaleInfoProvider }, pane);
      hist.priceScale().applyOptions(margins);
      c.macd = { hist, line: main, signal, frame: new LaneFrame() };
      hist.attachPrimitive(c.macd.frame);
    }
    const up = fade(color("pos"), 0.45), down = fade(color("neg"), 0.45);
    const v = c.lanes.macd?.data;
    c.macd.hist.setData(points(v?.hist ?? []).map((p) => ({ ...p, color: p.value < 0 ? down : up })));
    c.macd.line.applyOptions({ color: color("market-rest-fg") });
    c.macd.line.setData(points(v?.macd ?? []));
    c.macd.signal.applyOptions({ color: color("pro-support") });
    c.macd.signal.setData(points(v?.signal ?? []));
  }
  setLaneCursor(c, d, null);
  layoutPanes(c);
}

/** Số ở tên làn theo nến `i`; null là nến đã đóng cuối cùng. Nến đang khớp chưa có RSI, MACD nên hiện "—". */
export function setLaneCursor(c: ProChartHandle, d: Analysis, i: number | null): void {
  if (!c.rsi && !c.macd) return;
  const { rsi, macd } = c.lanes;
  const { color, fontFamily, figures, narrow } = paletteOf(c);
  const at = i ?? d.bars.length - 1;
  const look = { line: color("line-strong"), font: fontFamily, axisFont: `500 ${axisSize(narrow)}px ${figures}`, ink: color("muted") };
  const [low, high] = RSI_LEVELS;
  c.rsi?.frame.set({
    ...look, dash: [3, 3], band: { from: low, to: high, color: color("market-osc") }, ticks: [low, high].map((value) => ({ value, text: String(value) })),
    title: [{ text: `RSI ${rsi?.params[0]}`, color: color("fg-2"), strong: true }, { text: fmtDec1(rsi?.data?.values[at]), color: color("market-osc"), strong: true }],
  });
  c.macd?.frame.set({
    ...look, dash: [], band: null, ticks: [{ value: 0, text: "0%" }],
    title: [
      { text: `MACD ${macd?.params.join(", ")}`, color: color("fg-2"), strong: true }, { text: fmtPct2(macd?.data?.macd[at]), color: color("market-rest-fg"), strong: true },
      { text: `Tín hiệu ${fmtPct2(macd?.data?.signal[at])}`, color: color("pro-support") },
    ],
  });
}

/** "Đã thoát lên" / "Đã thoát xuống" cho nhãn của khung vùng giá và câu đọc màn hình. */
export const exitText = (direction: "up" | "down") => `Đã thoát ${direction === "up" ? "lên" : "xuống"}`;

/** Dải pha, vùng giá, nhãn sự kiện, thẻ giá hai biên trên trục. `shade`: độ đậm nền vùng giá, 0–1. */
export function applyLayers(c: ProChartHandle, d: Analysis, layers: ProLayers, shade: number): void {
  c.layers = layers;
  const { color, fontFamily, narrow } = paletteOf(c);
  c.ribbon.set(!layers.phase ? null : {
    segments: structurePhases(d).map((g) => {
      const known = isPhase(g.phase);
      const short = known ? g.phase : g.phase === "potential" ? "?" : "×";
      return {
        i0: g.i0, i1: g.i1, short, label: known ? `Pha ${g.phase}` : g.phase === "potential" ? "Chờ xác nhận" : "Vô hiệu",
        color: color(isPhase(g.phase) ? phaseColor(d, g.phase, g.i1) : "faint"),
      };
    }),
    font: `600 ${narrow ? 11 : 12}px ${fontFamily}`,
    bg: color("surface"),
  });
  const rng = boxRange(d.ranges);
  // Giá đã thoát: khung xám, dừng ở phiên thoát, không còn thẻ giá trên trục
  const exit = rng ? d.pro.box_exit ?? null : null;
  c.zone.set(!layers.range || !rng ? null : {
    i0: rng.i0, i1: exit ? exit.i : rng.i1, support: rng.support, resistance: rng.resistance, shade, exited: exit !== null,
    fill: color(exit ? "faint" : "pro-blue"), top: color(exit ? "muted" : "pro-blue"), bottom: color(exit ? "muted" : "pro-support"),
  });
  c.axis.patch({ range: !layers.range || !rng || exit ? [] : [{ price: rng.resistance, rank: 2, color: color("pro-blue") }, { price: rng.support, rank: 2, color: color("pro-support") }] });
  const tones = { climax: color("pro"), neutral: color("pro-blue"), demand: color("pos"), supply: color("neg") };
  // Sự kiện đang liệt kê ở Bản đồ sự kiện hiện rõ và xếp chỗ trước, các lần trước đó mờ hơn
  const listed = new Set(d.pro.events.map((e) => `${e.kind}|${e.date}`));
  c.drawings.top = layers.phase ? RIBBON_BOTTOM : 0;
  c.labels.patch({
    top: layers.phase ? RIBBON_BOTTOM : 4,
    exit: !layers.range || !rng || !exit ? null : {
      i: exit.i, support: rng.support, resistance: rng.resistance, color: color("fg-2"),
      texts: [`${exitText(exit.direction)} ${fmtDate(exit.date)}`, `Thoát ${fmtDateShort(exit.date)}`],
    },
  });
  c.marks.wyckoff = !layers.events ? [] : d.chart_events.map((e, id) => ({ e, id })).filter(({ e }) => e.status !== "rejected" && d.bars[e.i]).map(({ e, id }) => ({
      id, i: e.i, label: `${e.kind.replace(" nội bộ", "")}${e.status === "confirmed" ? "" : "?"}`,
      above: e.above, current: e.current || listed.has(`${e.kind}|${d.bars[e.i].t}`), color: tones[toneOf(e.kind)],
    }));
  syncLabels(c);
  layoutPanes(c);
}

/** Ghi chú của người dùng: `paint` đặt các ô HTML và kẻ đường nối màu vàng về nến. */
export function setNotes(c: ProChartHandle, paint: (ctx: CanvasRenderingContext2D, color: string) => void): void {
  const color = paletteOf(c).color("pro");
  c.notes.set((ctx) => paint(ctx, color));
}

export function setFocus(c: ProChartHandle, i: number | null): void {
  c.focus.set(i === null ? null : { i, color: paletteOf(c).color("fg"), top: c.layers.phase ? RIBBON_BOTTOM : 0 });
}

function syncLabels(c: ProChartHandle): void {
  const levels = [...c.levels.bands, ...c.levels.pattern];
  c.labels.patch({ events: [...c.marks.pattern, ...c.marks.wyckoff], levels });
  c.axis.patch({ levels: levels.filter((x) => x.tag !== false).map((x) => ({ price: x.price, color: x.color, rank: 1 })) });
}

const PATTERN_LEVELS: Record<LtsrLevel["key"], { color: string; dash: number[]; name: string; tag: boolean }> = {
  confirm: { color: "ltsr-confirm", dash: [7, 4], name: "LTSR xác nhận", tag: true },
  invalid: { color: "ltsr-fail", dash: [7, 4], name: "LTSR vô hiệu", tag: true },
  support: { color: "ltsr-test", dash: [2, 4], name: "Hỗ trợ lúc Test", tag: false },
  midpoint: { color: "ltsr-sell", dash: [2, 4], name: "Giữa phiên bán mạnh", tag: false },
  low_zone: { color: "ltsr-sell", dash: [], name: "Vùng đáy bán mạnh", tag: false },
};

/** Mẫu hình LTSR: mốc trên nến, các mức giá kèm tên; null là không vẽ. */
export function setPattern(c: ProChartHandle, d: Analysis, p: LtsrPattern | null): void {
  const { color } = paletteOf(c);
  c.marks.pattern = patternMarks(d, p).map((m) => {
    const last = m.event.mark ?? m.mark;
    return { id: m.id, i: m.i, label: m.mark, above: last === "C" || last === "F", current: true, color: color(PATTERN_COLOR[last]) };
  });
  const rows = (Object.keys(PATTERN_LEVELS) as LtsrLevel["key"][]).flatMap((key) => {
    const l = p?.levels.find((x) => x.key === key);
    return l ? [{ l, look: PATTERN_LEVELS[key] }] : [];
  });
  c.pattern.set(!rows.length ? null : { lines: rows.map(({ l, look }) => ({ i: Math.max(barIndexOf(d.bars, l.from), 0), price: l.price, price2: l.price2 ?? null, color: color(look.color), dash: look.dash })) });
  c.levels.pattern = rows.map(({ l, look }) => ({ price: l.price, color: color(look.color), tag: look.tag, texts: [`${look.name} ${fmtPrice(l.price)}`, look.name] }));
  syncLabels(c);
}

/** Vùng xác nhận, vùng bác bỏ theo kịch bản `main` (mốc của kịch bản kia là mốc bác bỏ); null là không vẽ. Nhãn ghi rõ hướng để không
 *  nhầm khi đang vẽ cả hai kịch bản. */
export function setBands(c: ProChartHandle, main: ProScenario | null, other: ProScenario | null): void {
  const { color } = paletteOf(c);
  const side = main?.id === "up" ? "tăng" : "giảm";
  const band = (s: ProScenario, text: string) => ({
    price: s.level, color: color(s.id === "up" ? "pos" : "neg"), texts: [`${text} ${side} · ${fmtPrice(s.level)}`, `${text} ${fmtPrice(s.level)}`],
  });
  const levels = !main || !other ? [] : [band(main, "Xác nhận"), band(other, "Bác bỏ")];
  c.bands.set(levels.length ? { bands: levels } : null);
  c.levels.bands = levels;
  syncLabels(c);
}

/** Nét vẽ đã lưu, điểm đầu của nét đang vẽ, khung Trading Range đang chọn. Nét có ngày trước dữ liệu đang hiện thì bỏ qua. */
export function setDrawings(c: ProChartHandle, d: Analysis, items: Drawing[], pending: { kind: DrawKind; a: DrawPoint } | null, selected: Drawing | null): void {
  const { color, figures } = paletteOf(c);
  const at = (p: DrawPoint) => ({ i: barIndexOf(d.bars, p.t), price: p.price });
  const spec = items.filter((x) => x.kind !== "text").map((x) => ({ kind: x.kind, a: at(x.a), b: x.b ? at(x.b) : null, on: x === selected, plain: x.plain })).filter((x) => x.kind === "hline" || (x.a.i >= 0 && x.b !== null && x.b.i >= 0));
  c.drawings.set({
    items: spec,
    pending: pending && { kind: pending.kind, a: at(pending.a) },
    line: color("pro-blue"), ruler: color("pro-ruler"), point: color("pro"), bg: color("pro-chip"), surface: color("surface"), font: `600 12px ${figures}`, unit: d.pro.unit,
  });
  const ranges = spec.flatMap(({ kind, a, b, on, plain }) => {
    if (kind !== "range" || !b || plain) return [];
    const low = Math.min(a.price, b.price), high = Math.max(a.price, b.price), edges = `${fmtPrice(low)} – ${fmtPrice(high)}`;
    return [{ from: a.i, to: b.i, low, high, on, texts: [`${edges} · ${fmtWeight((high / low - 1) * 100)} · ${fmtInt(b.i - a.i + 1)} ${d.pro.unit}`, edges] }];
  });
  const prices = items.filter((x) => x.kind === "hline").map((x) => x.a.price);
  c.labels.patch({ lines: { prices, color: color("pro-blue") }, ranges, rangeColor: color("pro") });
  c.axis.patch({ lines: prices.map((price) => ({ price, rank: 3, color: color("pro-blue") })) });
}

/** Vẽ (hoặc bỏ) đường minh họa của các kịch bản đang bật; `bars` là bề rộng vùng Dự đoán. */
export function setForecast(c: ProChartHandle, d: Analysis, scenarios: ProScenario[], bars: number, live: Live | null): void {
  const { color, fontFamily, figures, narrow } = paletteOf(c);
  const n = d.bars.length;
  const spec = !scenarios.length ? null : {
    start: n - 1, last: live ? live.index : n - 1, bars, gold: color("pro"), soft: color("pro-soft"), surface: color("surface"), font: `600 12px ${fontFamily}`,
    axisFont: `500 ${axisSize(narrow)}px ${figures}`, weekly: d.timeframe === "1W",
    paths: scenarios.map((s) => ({ label: s.label, short: s.id === "up" ? "Tăng" : "Giảm", values: s.path, color: color(s.id === "up" ? "pos" : "neg"), up: s.id === "up" })),
  };
  c.forecast.set(spec);
  c.forecastVolume?.set(spec);
  c.labels.patch({ forecast: spec });
  c.axis.patch({ forecast: spec });
}

/** Số nến vùng Dự đoán cần chiếm khi đang hiện `bars` nến: 25,5% bề ngang, tối thiểu 76px. */
export function forecastBars(c: ProChartHandle, bars: number): number {
  const width = c.chart.timeScale().width();
  if (width <= 0) return Math.round(bars * 0.34);
  const zone = Math.max(FORECAST_MIN_PX, width * FORECAST_SHARE);
  return (zone / Math.max(width - zone, 60)) * bars;
}

/** Khung nhìn ban đầu: khoảng sáu tháng nến ngày, nới về trước để thấy trọn vùng giao dịch hiện tại. Khung hẹp thì ít nến hơn để thân nến còn đọc được. */
export function homeBars(c: ProChartHandle, d: Analysis): number {
  const n = d.bars.length;
  const narrow = c.width < NARROW_PX;
  const want = d.timeframe === "1W" ? 80 : 124;
  const rng = boxRange(d.ranges);
  const full = rng ? Math.max(want, n - rng.i0 + 8) : want;
  return Math.min(n, narrow ? Math.min(full, 110, Math.max(60, Math.round(c.width / 4))) : Math.min(full, 220));
}

export function spanOf(last: number, bars: number, right: number): Span {
  return { from: Math.max(last + 1 - bars, 0) - 0.5, to: last + right };
}

/** Pane khối lượng giữ khoảng 96px, thấp hơn khi có làn RSI, MACD; lề trên, dưới của vùng giá tính bằng px để dải pha và nhãn sự kiện không đè lên nến. */
function layoutPanes(c: ProChartHandle): void {
  const h = plotHeight(c);
  let priceH = h;
  const under = ([["volume", c.volume], ["rsi", c.rsi?.line], ["macd", c.macd?.hist]] as const).flatMap(([k, s]) => (s ? [{ k, pane: s.getPane() }] : []));
  c.laneHeights = {};
  if (under.length) {
    const lanes = Number(c.rsi !== null) + Number(c.macd !== null);
    const each = Math.min(LANE_PX[lanes], Math.round(lanes ? (h * LANES_SHARE) / under.length : h * VOLUME_SHARE));
    const px = under.map(({ k }) => (k !== "volume" && c.laneShare[k] ? Math.max(LANE_MIN_PX, c.laneShare[k] * h) : each));
    // Cửa sổ thấp hơn lúc kéo: các pane phụ cùng co lại để vùng nến còn chỗ
    const total = px.reduce((a, b) => a + b, 0), fit = Math.min(1, Math.max(h - PRICE_MIN_PX, h * LANES_SHARE) / total);
    let edge = TIME_AXIS_PX;
    priceH = h - total * fit;
    c.candles.getPane().setStretchFactor(priceH);
    for (let i = under.length - 1; i >= 0; i--) {
      const { k, pane } = under[i], size = px[i] * fit;
      pane.setStretchFactor(size);
      edge += size;
      c.laneHeights[k] = size;
      c.box.parentElement?.style.setProperty(`--edge-${k}`, `${Math.round(edge)}px`);
    }
  }
  if (priceH <= 0) return;
  const top = (c.layers.phase ? RIBBON_BOTTOM : 8) + (c.layers.events || c.layers.pattern ? 34 : 6);
  const bottom = c.layers.events || c.layers.pattern ? 36 : 10;
  c.candles.priceScale().applyOptions({ scaleMargins: { top: Math.min(0.32, top / priceH), bottom: Math.min(0.25, bottom / priceH) } });
}

/** Đặt chiều cao một làn theo px, lấy chỗ của vùng nến (các làn khác giữ nguyên). Trả về tỷ lệ so với chiều cao vẽ để nhớ và để đổi cỡ
 *  cửa sổ thì làn co theo; null khi làn đang tắt. */
export function resizeLane(c: ProChartHandle, k: Lane, px: number): number | null {
  const h = plotHeight(c), now = c.laneHeights;
  if (h <= 0 || now[k] === undefined) return null;
  const others = Object.entries(now).reduce((sum, [id, v]) => (id === k ? sum : sum + v), 0);
  const next = Math.max(LANE_MIN_PX, Math.min(px, h - others - PRICE_MIN_PX));
  c.laneShare = { ...c.laneShare, [k]: next / h };
  layoutPanes(c);
  return next / h;
}

/** Tỷ lệ chiều cao đang dùng của một làn; null khi làn đang tắt. */
export function laneShareOf(c: ProChartHandle, k: Lane): number | null {
  const px = c.laneHeights[k], h = plotHeight(c);
  return px === undefined || h <= 0 ? null : px / h;
}

const plotHeight = (c: ProChartHandle) => (c.box.clientHeight || c.chart.options().height) - TIME_AXIS_PX;

/** Đổi cỡ canvas là xóa trắng canvas nên vẽ lại ngay trong lần gọi này, giữ đúng đoạn nến đang xem. Khung đang ẩn (0px) thì giữ nguyên. */
export function resizeChart(c: ProChartHandle): boolean {
  const w = c.box.clientWidth, h = c.box.clientHeight;
  if (!w || !h) return false;
  const time = c.chart.timeScale();
  const seen = c.base.candles.length ? time.getVisibleLogicalRange() : null;
  c.width = w;
  layoutPanes(c);
  c.chart.resize(w, h, true);
  if (seen) time.setVisibleLogicalRange(seen);
  return true;
}

/** Trình duyệt có thể thu hồi bộ nhớ GPU của canvas (tab nền lâu, driver khởi động lại); khi trả lại canvas trống và thư viện
 *  không tự vẽ. Nghe sự kiện khôi phục và lúc quay lại tab để vẽ lại. Trả về hàm gỡ. */
export function watchCanvas(c: ProChartHandle): () => void {
  const repaint = () => c.chart.applyOptions({});
  const onVisible = () => { if (!document.hidden) repaint(); };
  c.box.addEventListener("contextrestored", repaint, true);   // sự kiện không nổi bọt: bắt ở pha capture
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("pageshow", repaint);
  return () => {
    c.box.removeEventListener("contextrestored", repaint, true);
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("pageshow", repaint);
  };
}
