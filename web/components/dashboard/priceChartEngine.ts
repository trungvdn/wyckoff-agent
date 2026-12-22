// Vòng đời của biểu đồ nến (Lightweight Charts), tách khỏi React (22/12/2026). Biểu đồ chỉ dựng MỘT lần khi thẻ gắn vào trang
// (`createPriceChart`); đổi mã, khung, lớp vẽ, bộ lọc, giao diện chỉ cập nhật trên biểu đồ đang có:
// - `applyData`: nến và EMA (đổi dữ liệu hoặc giao diện), bằng `setData` / `applyOptions`;
// - `applyVolume`: pane khối lượng và nhãn VSA;
// - `applyOverlays`: hộp TR, pha, nhãn sự kiện, mức giá, vạch tô sáng (gắn lại primitive, không đụng tới nến).
// `resizeChart` và `watchCanvas` giữ canvas không bao giờ trống: đổi cỡ thì vẽ ngay, mất bộ nhớ GPU thì vẽ lại.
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
  type ISeriesPrimitive,
  type SeriesType,
  type Time,
} from "lightweight-charts";
import { fmtDate, fmtPrice, fmtVolume } from "@/lib/format";
import type { Analysis, ChartEvent } from "@/lib/types";
import { EventLabels, FocusMarker, PaneLabel, PhaseBands, RangeBoxes, StageStrip, type FocusSpec } from "./chartPrimitives";
import { tickLabel, timeToIso } from "./chartTime";
import { modelOf } from "./insight";
import { baseKind, currentRange, kindToken, rangeStructure } from "./wyckoffUi";

export type LayerId = "range" | "phase" | "events" | "levels" | "ema" | "volume" | "vsa" | "rejected";
export type Layers = Record<LayerId, boolean>;
export type Span = { from: number; to: number };

export const RIGHT_GAP = 4;   // số ô trống bên phải nến cuối
const DENSE_BARS = 160;       // nhìn rộng hơn: ẩn chữ sự kiện của các cấu trúc cũ để biểu đồ đỡ dày
const NARROW_PX = 560;        // khung hẹp hơn: chữ trục nhỏ, bỏ tên TR và tên mức giá
const STAGE_STRIP_ALPHA = 0.3;
const POTENTIAL_STRIP_ALPHA = 0.14;
const VOLUME_PX = 150;        // chiều cao pane khối lượng (px, 10/12/2026) khi khung đủ cao
const VOLUME_SHARE = 0.24;    // khung thấp (màn laptop 768px) thì pane khối lượng tối đa 24% vùng vẽ, nhường chỗ cho vùng giá
export const TIME_AXIS_PX = 28;      // dải ngày ở đáy biểu đồ, không thuộc pane nào
export const volumePx = (boxH: number) => Math.min(VOLUME_PX, Math.round((boxH - TIME_AXIS_PX) * VOLUME_SHARE));
const MARGIN_TOP_PX = 64;     // lề trên vùng giá: dòng OHLCV nổi (~20px) + nhãn sự kiện trên nến
const MARGIN_BOTTOM_PX = 48;  // lề dưới vùng giá: nhãn sự kiện dưới nến
const SAME_LEVEL_PCT = 0.15;  // hai mức cách nhau dưới 0,15% coi là trùng, chỉ vẽ một đường

const VOLUME_FORMAT = { type: "custom", formatter: fmtVolume, minMove: 1 } as const;

export interface PriceChartHandle {
  box: HTMLElement;
  chart: IChartApi;
  candles: ISeriesApi<"Candlestick">;
  emaFast: ISeriesApi<"Line">;
  emaSlow: ISeriesApi<"Line">;
  volume: ISeriesApi<"Histogram"> | null;
  volumeMa: ISeriesApi<"Line"> | null;
  /** Dữ liệu đã đóng, để trả lại khi tắt nến realtime */
  base: { candles: CandlestickData<Time>[]; volume: HistogramData<Time>[] };
  liveColor: string;
  hollow: string;
  applied: boolean;            // đang có nến realtime trên biểu đồ
  phase: boolean;              // lớp Pha đang bật: chừa thêm lề dưới cho dải giai đoạn
  focus: FocusMarker | null;   // tô sáng phiên của sự kiện đang chọn ở danh sách
  focusSpec: FocusSpec | null;
  overlays: (() => void)[];    // gỡ các lớp vẽ của lần áp trước
  volumeExtras: (() => void)[];
}

/** Bộ màu hiện tại đọc từ biến CSS của khung (trong `.wy-terminal` là bộ màu của trang Wyckoff). */
function paletteOf(box: HTMLElement) {
  const css = getComputedStyle(box);
  return {
    color: (name: string) => css.getPropertyValue(`--color-${name}`).trim(),
    fontFamily: css.fontFamily,
    narrow: box.clientWidth < NARROW_PX,
  };
}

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

/** Dựng biểu đồ rỗng: khung, trục, series nến và EMA. Màu, dữ liệu, lớp vẽ do các hàm `apply*` đặt. */
export function createPriceChart(box: HTMLElement): PriceChartHandle {
  const chart = createChart(box, {
    width: box.clientWidth,
    height: box.clientHeight,
    grid: { vertLines: { visible: false } },
    crosshair: { mode: CrosshairMode.Normal },
    // Chừa chỗ trên / dưới cho nhãn sự kiện: đặt theo px ở `layoutPanes` khi biết chiều cao vùng giá
    rightPriceScale: { scaleMargins: { top: 0.14, bottom: 0.16 } },
    timeScale: { rightOffset: RIGHT_GAP, minBarSpacing: 0.1, fixLeftEdge: true, tickMarkFormatter: tickLabel },
    localization: { locale: "vi-VN", timeFormatter: (t: Time) => fmtDate(timeToIso(t)) },
    // Vuốt dọc trên điện thoại vẫn cuộn trang; vuốt ngang để kéo biểu đồ
    handleScroll: { vertTouchDrag: false },
  });
  const candles = chart.addSeries(CandlestickSeries, {
    // Viền cùng màu thân để nến đã đóng trông như cũ; nến realtime thân rỗng, viền màu live
    borderVisible: true,
    // Giá hiện tại: nét liền mảnh, khác nét đứt của biên TR và nét chấm của các mức
    priceLineVisible: false,
    priceLineStyle: LineStyle.Solid,
    priceLineWidth: 1,
    priceFormat: { type: "custom", formatter: fmtPrice, minMove: 0.01 },
  });
  // EMA Cross: chỉ để tham khảo, không dùng trong phân loại Wyckoff
  const ema = () => chart.addSeries(LineSeries, { lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, visible: false });
  return {
    box, chart, candles, emaFast: ema(), emaSlow: ema(), volume: null, volumeMa: null,
    base: { candles: [], volume: [] }, liveColor: "", hollow: "", applied: false, phase: false,
    focus: null, focusSpec: null, overlays: [], volumeExtras: [],
  };
}

/** Màu của khung biểu đồ, nến và EMA theo giao diện, rồi nạp nến đã đóng của `d`. */
export function applyData(c: PriceChartHandle, d: Analysis): void {
  const { color, fontFamily, narrow } = paletteOf(c.box);
  const cross = { color: color("fg-2"), labelBackgroundColor: color("raised") };
  c.chart.applyOptions({
    layout: {
      background: { type: ColorType.Solid, color: color("surface") },
      textColor: color("muted"),
      fontFamily,
      fontSize: narrow ? 10 : 11,   // màn hẹp: trục giá hẹp hơn, nhường chỗ cho nến
      panes: { separatorColor: color("line-strong"), separatorHoverColor: color("line") },
    },
    grid: { horzLines: { color: color("grid") } },
    crosshair: { vertLine: cross, horzLine: cross },
    rightPriceScale: { borderColor: color("line-strong") },
    timeScale: { borderColor: color("line-strong") },
  });
  const up = color("pos"), down = color("neg");
  c.candles.applyOptions({
    upColor: up, wickUpColor: up, borderUpColor: up,
    downColor: down, wickDownColor: down, borderDownColor: down,
    priceLineColor: color("fg-2"),
  });
  c.liveColor = color("live");
  c.hollow = color("surface");
  c.base.candles = d.bars.map((b) => ({ time: b.t as Time, open: b.o, high: b.h, low: b.l, close: b.c }));
  c.candles.setData(c.base.candles);
  c.applied = false;
  c.emaFast.applyOptions({ color: color("ema-fast") });
  c.emaFast.setData(d.bars.flatMap((b) => (b.ema_fast != null ? [{ time: b.t as Time, value: b.ema_fast }] : [])));
  c.emaSlow.applyOptions({ color: color("ema-slow") });
  c.emaSlow.setData(d.bars.flatMap((b) => (b.ema_slow != null ? [{ time: b.t as Time, value: b.ema_slow }] : [])));
}

/** Đổi mã / khung: trục giá về tự co theo nến (người dùng có thể đã kéo trục ở mã trước). */
export function resetPriceScale(c: PriceChartHandle): void {
  c.candles.priceScale().applyOptions({ autoScale: true });
  c.volume?.priceScale().applyOptions({ autoScale: true });
}

/** Pane khối lượng: phiên tăng xanh nhạt, phiên giảm đỏ nhạt; phiên SC đỏ đậm, SOS xanh đậm; đường TB20; chấm VSA.
 *  Tắt lớp thì gỡ hai series, thư viện tự bỏ pane trống. `span`: khung nhìn hiện tại, để biết đang xem dày hay thưa. */
export function applyVolume(c: PriceChartHandle, d: Analysis, layers: Pick<Layers, "volume" | "vsa">, span: Span | null): void {
  for (const off of c.volumeExtras.splice(0)) off();
  if (!layers.volume) {
    if (c.volume) c.chart.removeSeries(c.volume);
    if (c.volumeMa) c.chart.removeSeries(c.volumeMa);
    c.volume = c.volumeMa = null;
    c.base.volume = [];
    layoutPanes(c);
    return;
  }
  const { color, fontFamily, narrow } = paletteOf(c.box);
  const volume = (c.volume ??= c.chart.addSeries(HistogramSeries, { priceFormat: VOLUME_FORMAT, priceLineVisible: false, lastValueVisible: false }, 1));
  const eventAt = new Map(d.chart_events.filter((e) => e.current).map((e) => [e.i, e.kind]));
  const tone = { sc: color("neg"), sos: color("pos"), up: color("pos-dim"), down: color("neg-dim") };
  c.base.volume = d.bars.map((b, i) => {
    const kind = eventAt.get(i);
    return { time: b.t as Time, value: b.v, color: kind === "SC" ? tone.sc : kind === "SOS" ? tone.sos : b.c >= b.o ? tone.up : tone.down };
  });
  volume.setData(c.base.volume);
  attach(volume, new PaneLabel("Khối lượng", color("muted"), `12px ${fontFamily}`), c.volumeExtras);
  c.volumeMa ??= c.chart.addSeries(LineSeries, {
    lineWidth: 1, lineStyle: LineStyle.SparseDotted, priceFormat: VOLUME_FORMAT, priceLineVisible: false, crosshairMarkerVisible: false,
  }, 1);
  c.volumeMa.applyOptions({ color: color("event"), title: narrow ? "" : "TB20" });
  c.volumeMa.setData(d.bars.flatMap((b) => (b.vma ? [{ time: b.t as Time, value: b.vma }] : [])));
  layoutPanes(c);

  // Nhãn khối lượng VSA: chấm trên cột khối lượng, màu theo phía cung / cầu; xem quá DENSE_BARS nến thì chỉ nhãn mạnh
  const notes = layers.vsa ? d.volume_notes ?? [] : [];
  if (!notes.length) return;
  const vsa = createSeriesMarkers(volume, []);
  const marks = notes.map((v) => ({
    strong: v.strong,
    mark: { time: v.t as Time, position: "aboveBar" as const, shape: "circle" as const, size: v.strong ? 0.9 : 0.6, color: color(v.tone) },
  }));
  let dense: boolean | null = null;
  const sync = (r: Span | null) => {
    if (!r) return;
    const next = r.to - r.from > DENSE_BARS;
    if (next === dense) return;
    dense = next;
    vsa.setMarkers(marks.filter((m) => !next || m.strong).map((m) => m.mark));
  };
  sync(span ?? { from: 0, to: 0 });
  c.chart.timeScale().subscribeVisibleLogicalRangeChange(sync);
  c.volumeExtras.push(() => {
    c.chart.timeScale().unsubscribeVisibleLogicalRangeChange(sync);
    vsa.detach();
  });
}

function attach<T extends SeriesType>(series: ISeriesApi<T>, primitive: ISeriesPrimitive<Time>, into: (() => void)[]): void {
  series.attachPrimitive(primitive);
  into.push(() => series.detachPrimitive(primitive));
}

/** Các lớp vẽ trên vùng giá: dải pha, hộp TR, mức giá, điểm cắt EMA, nhãn sự kiện, dải giai đoạn, vạch tô sáng. */
export function applyOverlays(c: PriceChartHandle, d: Analysis, layers: Layers, hiddenKinds: string[]): void {
  for (const off of c.overlays.splice(0)) off();
  const { color, fontFamily, narrow } = paletteOf(c.box);
  const { candles } = c;
  const event = color("event");
  const add = (p: ISeriesPrimitive<Time>) => attach(candles, p, c.overlays);
  candles.applyOptions({ priceLineVisible: layers.levels });
  c.emaFast.applyOptions({ visible: layers.ema });
  c.emaSlow.applyOptions({ visible: layers.ema });

  if (layers.phase) add(new PhaseBands(
    d.phase_segments.map((g) => ({ ...g, label: phaseBandLabel(g.phase), color: color(`phase-${g.phase.toLowerCase()}`), fill: g.phase !== "potential" && g.phase !== "invalid" })),
    `600 11px ${fontFamily}`,
  ));
  // Gắn sau dải pha để nằm đè lên; viền giúp vùng giao dịch nổi trên mọi màu pha
  if (layers.range) add(new RangeBoxes(d.ranges.map((r) => {
    // Range tô theo cấu trúc của dải giai đoạn trùng nó (cùng màu dải ở đáy): tích lũy vàng, tái tích lũy xanh, phân phối và
    // tái phân phối đỏ, chưa phân định vàng nhạt
    const st = rangeStructure(r, d.stage_segments);
    return {
      ...r,
      color: st?.kind === "distribution" ? color("neg") : st?.kind === "accumulation" ? event : st ? color("pos") : color("event-dim"),
      opacity: r.current ? 0.07 : 0.035,
      borderOpacity: r.current ? 0.7 : 0.3,
      label: narrow ? undefined : `TR#${r.id}${st ? ` · ${st.label}` : ""}`,
    };
  }), color("pos"), `600 10px ${fontFamily}`, color("surface")));

  // Mức giá: biên TR nét đứt xám; mức xác nhận / vô hiệu nét chấm xanh / đỏ, tên theo vị trí so với giá (kháng cự phía
  // trên, hỗ trợ phía dưới); mục tiêu P&F chấm thưa vàng. Mức trùng biên TR (hoặc trùng nhau) chỉ vẽ một lần.
  if (layers.levels) {
    const lastClose = d.bars[d.bars.length - 1]?.c ?? 0;
    const drawn: number[] = [];
    const line = (price: number, lineColor: string, style: LineStyle, title: string) => {
      if (drawn.some((p) => Math.abs(p / price - 1) * 100 < SAME_LEVEL_PCT)) return;
      drawn.push(price);
      const pl = candles.createPriceLine({ price, color: lineColor, lineWidth: 1, lineStyle: style, axisLabelVisible: true, title: narrow ? "" : title });
      c.overlays.push(() => candles.removePriceLine(pl));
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
  if (layers.ema) {
    const crosses = createSeriesMarkers(c.emaFast, d.ema_crosses.map((x) => ({
      time: d.bars[x.i].t as Time, position: "inBar" as const, shape: "circle" as const, size: 0.5, color: color(x.up ? "pos" : "neg"),
    })));
    c.overlays.push(() => crosses.detach());
  }
  if (layers.events) {
    const chartStatus = chartStatusOf(d);
    add(new EventLabels(
      d.chart_events
        .filter((e) => (layers.rejected || e.status !== "rejected") && !hiddenKinds.includes(baseKind(e.kind)))
        .map((e) => ({ ...e, status: chartStatus(e), high: d.bars[e.i].h, low: d.bars[e.i].l, color: color(kindToken(e.kind)) })),
      { major: `700 11px ${fontFamily}`, minor: `500 10px ${fontFamily}` },
      color("surface"),
      DENSE_BARS,
    ));
  }
  if (layers.phase) {
    const stageColor = {
      up: color("pos"), down: color("neg"), up_potential: color("pos"), down_potential: color("neg"),
      range: color("event-dim"), accumulation: event, accumulation_developing: event, accumulation_potential: event,
      reaccumulation: color("pos"), reaccumulation_developing: color("pos"), reaccumulation_potential: color("pos"),
      distribution: color("neg"), distribution_developing: color("neg"), distribution_potential: color("neg"),
      redistribution: color("neg"), redistribution_developing: color("neg"), redistribution_potential: color("neg"), none: color("pending"),
    };
    add(new StageStrip(
      d.stage_segments.map((s) => ({ ...s, color: stageColor[s.kind], alpha: s.kind.endsWith("_potential") || s.kind.endsWith("_developing") ? POTENTIAL_STRIP_ALPHA : STAGE_STRIP_ALPHA })),
      color("fg"),
      `600 11px ${fontFamily}`,
    ));
  }
  c.focus = new FocusMarker(event, color("bg"), `600 11px ${fontFamily}`);
  add(c.focus);
  c.focus.set(c.focusSpec);
  if (c.phase !== layers.phase) {
    c.phase = layers.phase;
    layoutPanes(c);
  }
}

/** Tô sáng một phiên; nhớ lại để gắn lại sau mỗi lần thay lớp vẽ. */
export function setFocus(c: PriceChartHandle, spec: FocusSpec | null): void {
  c.focusSpec = spec;
  c.focus?.set(spec);
}

/** Chia chiều cao: pane khối lượng giữ `volumePx`, phần còn lại cho vùng giá. Lề trên / dưới của vùng giá tính bằng px
 *  (21/12/2026): trên đủ cho dòng OHLCV nổi góc trái và nhãn sự kiện xếp hai tầng, dưới đủ cho nhãn dưới nến (cộng dải giai
 *  đoạn khi bật lớp Pha), để nhãn không bị cắt hay đè dòng OHLCV. */
function layoutPanes(c: PriceChartHandle): void {
  const boxH = c.box.clientHeight;
  let priceH = boxH - TIME_AXIS_PX;
  const [pricePane, volumePane] = c.chart.panes();
  if (c.volume && volumePane) {
    const vol = volumePx(boxH);
    priceH = Math.max(priceH, vol * 2) - vol;
    pricePane.setStretchFactor(priceH);
    volumePane.setStretchFactor(vol);
  }
  if (priceH <= 0) return;
  c.candles.priceScale().applyOptions({
    scaleMargins: { top: Math.min(0.3, MARGIN_TOP_PX / priceH), bottom: Math.min(0.3, (MARGIN_BOTTOM_PX + (c.phase ? 16 : 0)) / priceH) },
  });
}

/** Đổi cỡ theo khung. Đổi cỡ canvas là xóa trắng canvas, nên vẽ lại NGAY trong lần gọi này (`forceRepaint`): nến, khối lượng và
 *  trục cùng một khung hình. Khung nhìn (`span`) đặt trước để lần vẽ đó đã đúng. Khung đang ẩn (0px) thì giữ nguyên. */
export function resizeChart(c: PriceChartHandle, span: Span | null): void {
  const w = c.box.clientWidth, h = c.box.clientHeight;
  if (!w || !h) return;
  layoutPanes(c);
  if (span) c.chart.timeScale().setVisibleLogicalRange(span);
  c.chart.resize(w, h, true);
}

/** Trình duyệt có thể thu hồi bộ nhớ GPU của canvas (tab nền lâu, thiếu bộ nhớ đồ họa, driver khởi động lại); khi trả lại thì
 *  canvas trống và thư viện không tự vẽ lại, có khi chỉ một pane mất hình. Nghe sự kiện khôi phục và lúc quay lại tab để vẽ
 *  lại toàn bộ. Trả về hàm gỡ. */
export function watchCanvas(c: PriceChartHandle): () => void {
  const repaint = () => c.chart.applyOptions({});   // hẹn vẽ đầy đủ mọi pane; nhiều canvas khôi phục cùng lúc chỉ vẽ một lần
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
