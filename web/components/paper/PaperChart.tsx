"use client";

// Biểu đồ của tab Tổng quan (#85, docs/paper-trading.md#biểu-đồ-cổ-phiếu): nến ngày, khối lượng, dấu mua bán tại phiên
// có lệnh khớp của chính người dùng, đường giá vốn (nhãn bên trái), giá đặt của lệnh chờ, trần, tham chiếu, sàn của phiên áp dụng
// (token --color-ceiling, --color-ref, --color-floor; bật tắt ở thanh công cụ), EMA 20 và 50 do server tính.
// Lệnh đang soạn ở phiếu Đặt lệnh (orderDraft.ts) hiện thành đường liền kéo lên xuống được để đổi giá đặt, kèm mức Chốt lỗ, Chốt lãi.
// Nến hôm nay đang hình thành (#89, chỉ admin, nút Trực tiếp bật) vẽ như các phiên khác nhưng màu theo giá tham chiếu:
// từ tham chiếu trở lên xanh, dưới đỏ; chỉ để xem, không vào dữ liệu của tài khoản.
// Component bọc duy nhất gọi thư viện, để sau đổi sang TradingView Advanced Charts mà không sửa phần còn lại của trang.
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type SeriesMarker,
  type Time,
} from "lightweight-charts";
import { GripHorizontal } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { tickLabel, timeToIso } from "@/components/dashboard/chartTime";
import { cx } from "@/components/ui/Card";
import { fmtBoardPrice, fmtDate, fmtInt, fmtVolume } from "@/lib/format";
import { LeftPriceLabels, type LeftLabel } from "./chartLabel";
import { nearestTick, stepPrice } from "./estimate";
import type { DraftStore } from "./orderDraft";
import { useTheme } from "@/lib/useTheme";
import type { PaperChartData, RealtimeBar, RealtimeCandle } from "@/lib/types";

const RIGHT_GAP = 4;
/** Chiều cao trục thời gian (px): tay nắm đường lệnh không nằm đè lên trục */
const TIME_AXIS_H = 28;
/** Chiều cao ô giá trên trục phải (px): hai ô gần hơn mức này thì chồng nhau */
const AXIS_LABEL_H = 18;
type PresetId = "3m" | "6m" | "1y" | "3y" | "all";
const PRESETS: { id: PresetId; label: string; months?: number }[] = [
  { id: "3m", label: "3T", months: 3 },
  { id: "6m", label: "6T", months: 6 },
  { id: "1y", label: "1N", months: 12 },
  { id: "3y", label: "3N", months: 36 },
  { id: "all", label: "Tất cả" },
];

function span(id: PresetId, d: PaperChartData) {
  const n = d.bars.length;
  const months = PRESETS.find((p) => p.id === id)?.months;
  if (!months) return { from: 0, to: n - 1 + RIGHT_GAP };          // Tất cả
  const cutoff = new Date(`${d.bars[n - 1].t.slice(0, 10)}T00:00:00Z`);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - months);
  const iso = cutoff.toISOString().slice(0, 10);
  return { from: Math.max(d.bars.findIndex((b) => b.t >= iso), 0), to: n - 1 + RIGHT_GAP };
}

type Series = {
  candles: ISeriesApi<"Candlestick">; volume: ISeriesApi<"Histogram">; color: (name: string) => string; applied: boolean;
  /** Đường giá hiện tại (applyPriceLine) */
  current?: IPriceLine;
  /** Đường trung bình theo `PaperChartData.ema`, cùng thứ tự với EMA_TOKENS */
  ema: ISeriesApi<"Line">[];
  labels: LeftPriceLabels;
};

/** Màu từng đường EMA (globals.css) */
const EMA_TOKENS = ["ema-fast", "ema-slow"] as const;
const EMA_TEXT = ["text-ema-fast", "text-ema-slow"] as const;
const noDraft = () => null;
const noSub = () => () => {};

/** Nến realtime của hôm nay khi phiên đó chưa có trong dữ liệu đã đóng; null thì không vẽ. */
function liveCandle(d: PaperChartData, rt: RealtimeBar | null | undefined): { bar: RealtimeCandle; ref: number | null } | null {
  if (rt?.status !== "live" || !rt.bar) return null;
  const last = d.bars[d.bars.length - 1];
  if (!last || rt.bar.t.slice(0, 10) <= last.t.slice(0, 10)) return null;
  return { bar: rt.bar, ref: rt.quote?.ref ?? last.c };
}

/** Bằng tham chiếu vẫn xanh, như người dùng chốt ngày 25/11/2026; không có tham chiếu thì so với giá mở cửa. */
function liveTone(bar: RealtimeCandle, ref: number | null): "pos" | "neg" {
  return bar.c >= (ref ?? bar.o) - 1e-9 ? "pos" : "neg";
}

/** Vẽ hoặc gỡ nến realtime mà không dựng lại biểu đồ: có thì `update`, vừa tắt thì nạp lại dữ liệu gốc. */
function applyLive(s: Series, d: PaperChartData, live: ReturnType<typeof liveCandle>) {
  if (live) {
    const tone = liveTone(live.bar, live.ref);
    const c = s.color(tone);
    const time = live.bar.t.slice(0, 10) as Time;
    s.candles.update({ time, open: live.bar.o, high: live.bar.h, low: live.bar.l, close: live.bar.c, color: c, wickColor: c, borderColor: c });
    s.volume.update({ time, value: live.bar.v, color: s.color(`${tone}-dim`) });
    s.applied = true;
  } else if (s.applied) {
    s.candles.setData(candleData(d));
    s.volume.setData(volumeData(d, s.color));
    s.applied = false;
  }
}

const TONE_CLS = { pos: "text-pos", neg: "text-neg" } as const;

/** Màu đường giá hiện tại: giá cuối (nến đang hình thành, không thì đóng cửa phiên mới nhất) so với tham chiếu của chính
 *  phiên đó (tham chiếu realtime, không thì đóng cửa phiên trước): tăng xanh, giảm đỏ, đứng giá vàng. */
function lastTone(d: PaperChartData, live: ReturnType<typeof liveCandle>): "pos" | "neg" | "ref" {
  const n = d.bars.length;
  const price = live?.bar.c ?? d.bars[n - 1]?.c;
  const ref = live ? live.ref : d.bars[n - 2]?.c ?? null;
  if (price == null || ref == null || Math.abs(price - ref) < 1e-9) return "ref";
  return price > ref ? "pos" : "neg";
}

/** Đường nét đứt ngang và ô giá trên trục phải tại giá hiện tại, cùng màu theo `lastTone` (đường giá có sẵn của thư viện
 *  tô ô giá theo màu nến nên tự vẽ). Tạo một lần cho mỗi biểu đồ, sau đó chỉ đổi giá và màu. */
function applyPriceLine(s: Series, d: PaperChartData, live: ReturnType<typeof liveCandle>) {
  const price = live?.bar.c ?? d.bars[d.bars.length - 1]?.c;
  if (price == null) return;
  const tone = lastTone(d, live);
  const opts = { price, color: s.color(tone), axisLabelColor: s.color(tone), axisLabelTextColor: s.color(tone === "ref" ? "bg" : `on-${tone}`) };
  if (s.current) s.current.applyOptions(opts);
  else s.current = s.candles.createPriceLine({ ...opts, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: "" });
}

const candleData = (d: PaperChartData) => d.bars.map((b) => ({ time: b.t.slice(0, 10) as Time, open: b.o, high: b.h, low: b.l, close: b.c }));
const volumeData = (d: PaperChartData, color: (name: string) => string) =>
  d.bars.map((b) => ({ time: b.t.slice(0, 10) as Time, value: b.v, color: color(b.c >= b.o ? "pos-dim" : "neg-dim") }));

export function PaperChart({ data: d, realtime, draft: store = null, leading, trailing }: {
  data: PaperChartData; realtime?: RealtimeBar | null;
  /** Lệnh đang soạn ở phiếu: vẽ đường kéo được khi cùng mã */
  draft?: DraftStore | null;
  /** Nút đứng đầu thanh công cụ (ẩn, hiện cột mã) */
  leading?: ReactNode;
  /** Nhóm nút ghim ở cuối thanh công cụ, không cuộn theo (phân tích nhanh) */
  trailing?: ReactNode;
}) {
  const drafted = useSyncExternalStore(store?.subscribe ?? noSub, store?.get ?? noDraft, noDraft);
  const draft = drafted?.symbol === d.symbol ? drafted : null;
  const [ema, setEma] = useState(true);
  const [bands, setBands] = useState(false);
  const handleRef = useRef<HTMLButtonElement>(null);
  const dragging = useRef(false);
  const orderPrice = useRef<number | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<Series | null>(null);
  const syncRef = useRef<(() => void) | null>(null);
  const [preset, setPreset] = useState<PresetId>("6m");
  const presetRef = useRef(preset);
  useEffect(() => {
    presetRef.current = preset;
  });
  const [hover, setHover] = useState<number | null>(null);
  const fitted = useRef("");
  const theme = useTheme();
  const n = d.bars.length;
  const live = liveCandle(d, realtime);
  const liveRef = useRef(live);
  useEffect(() => {
    liveRef.current = live;   // chạy trước hiệu ứng dựng biểu đồ bên dưới (thứ tự khai báo)
  });

  // Biểu đồ chỉ dựng lại khi nến hoặc trần / TC / sàn đổi (mã khác, phiên mới, đổi giao diện). Đổi tài khoản (#86) cùng
  // mã thì nến giữ nguyên: chỉ hiệu ứng lớp phủ bên dưới vẽ lại giá vốn, lệnh chờ, dấu khớp, khung thời gian giữ nguyên
  const last = d.bars[n - 1];
  const marketKey = [d.symbol, n, d.bars[0]?.t, last?.t, last?.o, last?.h, last?.l, last?.c, last?.v,
    d.quote?.ref, d.quote?.ceiling, d.quote?.floor].join("|");
  const dataRef = useRef(d);
  useEffect(() => {
    dataRef.current = d;
  });

  // Dựng biểu đồ một lần (và khi đổi giao diện): đổi mã không gỡ rồi dựng lại khung, chỉ nạp dữ liệu mới ở hiệu ứng sau,
  // nên nến mã cũ vẫn nằm trên biểu đồ (trang làm mờ) tới khi nến mã mới về, không có khoảnh khắc trống
  const hasBars = n > 0;
  useEffect(() => {
    const box = boxRef.current;
    if (!box || !hasBars) return;
    const css = getComputedStyle(document.documentElement);
    const color = (name: string) => css.getPropertyValue(`--color-${name}`).trim();
    const fontFamily = getComputedStyle(box).fontFamily;
    const chart = createChart(box, {
      width: box.clientWidth,
      height: box.clientHeight,
      layout: { background: { type: ColorType.Solid, color: color("surface") }, textColor: color("muted"), fontFamily, fontSize: 11, attributionLogo: true },
      grid: { vertLines: { visible: false }, horzLines: { color: color("grid") } },
      crosshair: { mode: CrosshairMode.Normal, vertLine: { color: color("fg-2"), labelBackgroundColor: color("raised") }, horzLine: { color: color("fg-2"), labelBackgroundColor: color("raised") } },
      rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.12, bottom: 0.2 }, minimumWidth: 62 },
      timeScale: { borderVisible: false, rightOffset: RIGHT_GAP, minBarSpacing: 0.5, fixLeftEdge: true, tickMarkFormatter: tickLabel },
      localization: { locale: "vi-VN", timeFormatter: (t: Time) => fmtDate(timeToIso(t)) },
      handleScroll: { vertTouchDrag: false },
    });
    const candles = chart.addSeries(CandlestickSeries, {
      upColor: color("pos"), downColor: color("neg"), wickUpColor: color("pos"), wickDownColor: color("neg"), borderVisible: false,
      priceLineVisible: false, lastValueVisible: false, priceFormat: { type: "custom", formatter: fmtBoardPrice, minMove: 0.01 },
    });
    const volume = chart.addSeries(HistogramSeries, { priceFormat: { type: "custom", formatter: fmtVolume, minMove: 1 }, priceLineVisible: false, lastValueVisible: false, priceScaleId: "volume" });
    // Khối lượng nằm chìm ở 16% dưới vùng giá, không chiếm khung riêng: phần giá cao nhất có thể ở màn thấp
    chart.priceScale("volume").applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } });
    const emaSeries = EMA_TOKENS.map((t) => chart.addSeries(LineSeries, { color: color(t), lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }));
    // Tay nắm đường lệnh là nút HTML: đặt lại vị trí sau mỗi lần biểu đồ vẽ nên luôn bám mức giá khi cuộn, phóng to
    const placeHandle = () => {
      const el = handleRef.current;
      if (!el) return;
      const y = orderPrice.current == null ? null : candles.priceToCoordinate(orderPrice.current);
      const on = y != null && y > 0 && y < box.clientHeight - TIME_AXIS_H;
      el.style.visibility = on ? "visible" : "hidden";
      if (on) el.style.transform = `translateY(${Math.round(y)}px)`;
    };
    const labels = new LeftPriceLabels(fontFamily, placeHandle);
    candles.attachPrimitive(labels);
    seriesRef.current = { candles, volume, color, applied: false, ema: emaSeries, labels };

    chart.timeScale().subscribeVisibleLogicalRangeChange(() => requestAnimationFrame(() => syncRef.current?.()));
    chart.subscribeCrosshairMove((param) => {
      const total = dataRef.current.bars.length + (liveRef.current ? 1 : 0);
      const i = param.point && param.logical !== undefined ? Math.round(param.logical) : null;
      setHover(i !== null && i >= 0 && i < total ? i : null);
    });
    const ro = new ResizeObserver(() => { chart.resize(box.clientWidth, box.clientHeight); requestAnimationFrame(() => syncRef.current?.()); });
    ro.observe(box);
    chartRef.current = chart;
    return () => {
      ro.disconnect();
      chartRef.current = null;
      seriesRef.current = null;
      syncRef.current = null;
      chart.remove();
    };
  }, [theme, hasBars]);

  // Nạp nến, khối lượng, trần / TC / sàn khi dữ liệu thị trường đổi (mã khác, phiên mới): chỉ setData trên biểu đồ đang
  // có, rồi về khung thời gian đang chọn. `d` đọc qua dataRef, đổi theo marketKey.
  useEffect(() => {
    const s = seriesRef.current;
    const chart = chartRef.current;
    const d = dataRef.current;
    if (!s || !chart || d.bars.length === 0) return;
    const { candles, volume, color } = s;
    candles.setData(candleData(d));
    volume.setData(volumeData(d, color));
    s.ema.forEach((line, k) => line.setData((d.ema?.[k]?.values ?? []).flatMap((v, i) => (v == null || !d.bars[i] ? [] : [{ time: d.bars[i].t.slice(0, 10) as Time, value: v }]))));
    s.applied = false;
    applyLive(s, d, liveRef.current);
    applyPriceLine(s, d, liveRef.current);

    // Trần, tham chiếu, sàn: đường nét đứt và ô giá trên trục phải cùng một token (--color-ceiling, --color-ref,
    // --color-floor). Đường giá hiện tại (nét đứt, màu theo tham chiếu) trùng chỗ thì ô giá bị ẩn (syncBandLabels).
    const lines: { price: number; line: IPriceLine }[] = [];
    if (d.quote && bands) {
      for (const [price, name, title] of [[d.quote.ceiling, "ceiling", "Trần"], [d.quote.ref, "ref", "TC"], [d.quote.floor, "floor", "Sàn"]] as const) {
        const line = candles.createPriceLine({ price, color: color(name), axisLabelColor: color(name), axisLabelTextColor: color("bg"),
          lineWidth: 1, lineStyle: LineStyle.Dashed, title });
        lines.push({ price, line });
      }
    }
    // Ô giá Trần / Sàn trên trục phải trùng chỗ ô giá hiện tại (vd. đang trần): ẩn ô đó, giữ đường và chữ;
    // tính lại theo toạ độ mỗi khi khung thời gian, kích thước hay nến realtime đổi
    const syncBandLabels = () => {
      if (seriesRef.current !== s) return;    // rAF tới sau khi biểu đồ đã gỡ
      const last = liveRef.current?.bar.c ?? d.bars[d.bars.length - 1].c;
      const y = candles.priceToCoordinate(last);
      for (const b of lines) {
        const by = candles.priceToCoordinate(b.price);
        b.line.applyOptions({ axisLabelVisible: y == null || by == null || Math.abs(by - y) >= AXIS_LABEL_H });
      }
    };
    if (fitted.current !== `${marketKey}|${theme}`) {
      fitted.current = `${marketKey}|${theme}`;     // bật tắt Trần / TC / Sàn thì giữ khung thời gian đang xem
      chart.timeScale().setVisibleLogicalRange(span(presetRef.current, d));
    }
    requestAnimationFrame(syncBandLabels);
    syncRef.current = syncBandLabels;
    return () => {
      if (syncRef.current === syncBandLabels) syncRef.current = null;
      if (seriesRef.current !== s) return;     // biểu đồ đã gỡ cùng lúc (đổi giao diện): không còn gì để gỡ
      for (const b of lines) candles.removePriceLine(b.line);
    };
  }, [marketKey, theme, hasBars, bands]);

  useEffect(() => { seriesRef.current?.ema.forEach((x) => x.applyOptions({ visible: ema })); }, [ema, theme, hasBars]);

  // Lớp phủ của tài khoản: dấu khớp, giá vốn (nét đứt dài), lệnh chờ (nét đứt) kèm chữ ở mép trái vùng giá
  // (LeftPriceLabels, không bao giờ đè giá cuối và nhãn trần, TC, sàn ở trục phải). Gỡ rồi vẽ lại khi số liệu đổi.
  useEffect(() => {
    const s = seriesRef.current;
    if (!s) return;
    const { candles, color } = s;
    // Dấu khớp: gộp theo phiên và chiều; phiên chưa có nến (khớp hôm nay, cache chưa đồng bộ) thì bỏ
    const days = new Set(d.bars.map((b) => b.t.slice(0, 10)));
    const groups = new Map<string, { side: "buy" | "sell"; qty: number; value: number }>();
    for (const f of d.fills) {
      if (!days.has(f.session_date)) continue;
      const key = `${f.session_date}|${f.side}`;
      const g = groups.get(key) ?? { side: f.side, qty: 0, value: 0 };
      g.qty += f.quantity;
      g.value += f.quantity * f.price;
      groups.set(key, g);
    }
    // Dấu khớp chỉ là mũi tên, không kèm chữ: chữ của thư viện vẽ dưới / trên nến, ở các phiên gần mép phải sẽ đè nhãn
    // Trần, TC, Sàn và ô giá cuối (khung hẹp 1366, 1440 px). Giá khớp hiện ở dòng OHLC khi rê chuột vào phiên đó.
    const markers: SeriesMarker<Time>[] = [...groups.entries()]
      .map(([key, g]) => ({
        time: key.split("|")[0] as Time,
        position: g.side === "buy" ? ("belowBar" as const) : ("aboveBar" as const),
        shape: g.side === "buy" ? ("arrowUp" as const) : ("arrowDown" as const),
        color: color(g.side === "buy" ? "pos" : "neg"),
      }))
      .sort((a, b) => String(a.time).localeCompare(String(b.time)));
    const markerPlugin = createSeriesMarkers(candles, markers);
    const lines: IPriceLine[] = [];
    const left: LeftLabel[] = [];
    if (d.avg_cost != null) {
      lines.push(candles.createPriceLine({ price: d.avg_cost, color: color("fg-2"), lineWidth: 1, lineStyle: LineStyle.LargeDashed, title: "" }));
      left.push({ price: d.avg_cost, text: `Giá vốn ${fmtBoardPrice(d.avg_cost)}`, color: color("fg-2"), textColor: color("surface") });
    }
    for (const o of d.pending) {
      const tone = o.side === "buy" ? "pos" : "neg";
      lines.push(candles.createPriceLine({ price: o.price, color: color(tone), lineWidth: 1, lineStyle: LineStyle.Dashed, title: "" }));
      left.push({ price: o.price, text: `Chờ ${o.side === "buy" ? "mua" : "bán"} ${fmtInt(o.quantity)} @ ${fmtBoardPrice(o.price)}`, color: color(tone), textColor: color(`on-${tone}`) });
    }
    s.labels.setGroup("account", left);
    return () => {
      if (seriesRef.current !== s) return;     // biểu đồ đã gỡ cùng lúc (mã khác, đổi giao diện): không còn gì để gỡ
      markerPlugin.detach();
      for (const l of lines) candles.removePriceLine(l);
      s.labels.setGroup("account", []);
    };
  }, [d, marketKey, theme]);

  // Đường lệnh đang soạn (liền, dày) và mức Chốt lỗ, Chốt lãi định đặt kèm (nét chấm). Khung giá tự giãn để chứa mức giá đặt
  const draftKey = draft ? `${draft.side}|${draft.price}|${draft.loss?.trigger}|${draft.profit?.trigger}` : "";
  const draftRef = useRef(draft);
  useEffect(() => { draftRef.current = draft; });
  useEffect(() => {
    const s = seriesRef.current;
    const o = draftRef.current;
    orderPrice.current = o?.price ?? null;
    if (!s) return;
    if (!dragging.current) s.labels.setReach(o?.price ?? null);     // đang kéo thì giữ khung giá đứng yên dưới con trỏ
    if (!o || o.price == null) { s.labels.setGroup("draft", []); return; }
    const { candles, color } = s;
    const tone = o.side === "buy" ? "pos" : "neg";
    const lines = [candles.createPriceLine({ price: o.price, color: color(tone), axisLabelColor: color(tone), axisLabelTextColor: color(`on-${tone}`),
      lineWidth: 2, lineStyle: LineStyle.Solid, title: "" })];
    const left: LeftLabel[] = [];
    for (const [x, name, t] of [[o.loss, "Chốt lỗ", "neg"], [o.profit, "Chốt lãi", "pos"]] as const) {
      if (!x) continue;
      lines.push(candles.createPriceLine({ price: x.trigger, color: color(t), lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: false, title: "" }));
      left.push({ price: x.trigger, text: `${name} ${x.pct}% ${fmtBoardPrice(x.trigger)}`, color: color(t), textColor: color(`on-${t}`) });
    }
    s.labels.setGroup("draft", left);
    return () => {
      if (seriesRef.current !== s) return;
      for (const l of lines) candles.removePriceLine(l);
    };
  }, [draftKey, theme, hasBars]);

  // Kéo tay nắm: đổi toạ độ thành giá hợp lệ gần nhất trong trần sàn rồi báo phiếu; phiếu ghi lại vào kho, đường vẽ theo
  function onDrag(e: React.PointerEvent) {
    const s = seriesRef.current;
    const box = boxRef.current;
    if (!dragging.current || !s || !box || !draft || !store) return;
    const raw = s.candles.coordinateToPrice(e.clientY - box.getBoundingClientRect().top);
    if (raw == null) return;
    const p = nearestTick(raw, draft.bands, draft.floor, draft.ceiling);
    if (p !== draft.price) store.pick(p);
  }
  function onHandleKey(e: React.KeyboardEvent) {
    if (!draft || draft.price == null || !store || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    e.preventDefault();
    store.pick(stepPrice(draft.price, e.key === "ArrowUp" ? 1 : -1, draft.bands, draft.floor, draft.ceiling));
  }

  // Nến realtime đổi mỗi 3 giây: chỉ cập nhật nến cuối
  const liveKey = live ? `${live.bar.t}|${live.bar.o}|${live.bar.h}|${live.bar.l}|${live.bar.c}|${live.bar.v}|${live.ref}` : "";
  useEffect(() => {
    if (seriesRef.current) {
      applyLive(seriesRef.current, d, liveRef.current);
      applyPriceLine(seriesRef.current, d, liveRef.current);
    }
    syncRef.current?.();
  }, [liveKey, d]);

  function selectPreset(id: PresetId) {
    setPreset(id);
    chartRef.current?.timeScale().setVisibleLogicalRange(span(id, d));
  }

  if (n === 0) return <p className="m-0 text-sm text-muted">Chưa có dữ liệu giá của {d.symbol}.</p>;
  const onLive = live != null && (hover == null || hover >= n);
  const b = onLive ? live.bar : d.bars[Math.min(hover ?? n - 1, n - 1)];
  // Lệnh khớp của phiên đang xem (rê chuột, mặc định phiên cuối), thay cho chữ trên dấu khớp: "Mua 20.40 (300 cp)"
  const day = b.t.slice(0, 10);
  const dayFills = (["buy", "sell"] as const).map((side) => {
    const fs = d.fills.filter((f) => f.session_date === day && f.side === side);
    const qty = fs.reduce((s, f) => s + f.quantity, 0);
    return qty > 0 ? { side, qty, avg: fs.reduce((s, f) => s + f.quantity * f.price, 0) / qty } : null;
  }).filter((x) => x != null);
  const at = Math.min(hover ?? n - 1, n - 1);
  const word = draft?.side === "sell" ? "Bán" : "Mua";
  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Thanh công cụ một hàng cao 36px; màn hẹp thì cuộn ngang, không xuống dòng */}
      <div className="@container/tools flex h-9 flex-none items-center border-b border-line max-sm:h-11">
        <div className="no-scrollbar flex h-full min-w-0 flex-1 items-center gap-0.5 overflow-x-auto pl-2.5 text-xs max-[23.75rem]:pl-1">
          {leading}
          <div role="group" aria-label="Khoảng thời gian hiển thị" className="flex flex-none gap-0.5">
            {PRESETS.map((o) => (
              <button key={o.id} type="button" aria-pressed={preset === o.id} onClick={() => selectPreset(o.id)} className={toolCls(preset === o.id)}>{o.label}</button>
            ))}
          </div>
          <span aria-hidden="true" className="mx-1.5 h-4 w-px flex-none bg-line-strong" />
          <button type="button" aria-pressed={ema} onClick={() => setEma((x) => !x)} title="Đường trung bình lũy thừa của giá đóng cửa 20 và 50 phiên" className={toolCls(ema)}>EMA 20 · 50</button>
          <button type="button" aria-pressed={bands} onClick={() => setBands((x) => !x)} disabled={!d.quote} title="Giá trần, tham chiếu và sàn của phiên áp dụng" className={toolCls(bands)}>Trần / TC / Sàn</button>
        </div>
        {trailing}
      </div>
      <div className="relative min-h-0 flex-1">
        <div
          ref={boxRef}
          role="img"
          aria-label={`Biểu đồ nến ngày ${d.symbol}, ${n} phiên, kèm khối lượng, EMA 20 và 50, dấu lệnh khớp của bạn, giá vốn, lệnh chờ và lệnh đang soạn.`}
          className="absolute inset-0 overflow-hidden font-mono"
        />
        {/* Số của phiên đang xem (rê chuột, mặc định phiên cuối), nằm trên biểu đồ như bảng điện nên không chiếm hàng riêng */}
        <div className="pointer-events-none absolute inset-x-3 top-1.5 z-[2] flex flex-wrap gap-x-3 font-mono text-xs leading-[18px] text-muted tabular-nums">
          <span className="text-fg-2">{fmtDate(b.t)}{onLive && " · đang hình thành"}</span>
          <span>O <span className="text-fg-2">{fmtBoardPrice(b.o)}</span></span>
          <span>H <span className="text-fg-2">{fmtBoardPrice(b.h)}</span></span>
          <span>L <span className="text-fg-2">{fmtBoardPrice(b.l)}</span></span>
          <span>C <span className={onLive ? TONE_CLS[liveTone(live.bar, live.ref)] : "text-fg-2"}>{fmtBoardPrice(b.c)}</span></span>
          <span>KL <span className="text-fg-2">{fmtVolume(b.v)}</span></span>
          {ema && d.ema?.map((x, k) => <span key={x.period} className={cx("max-sm:hidden", EMA_TEXT[k])}>EMA{x.period} {fmtBoardPrice(x.values[at])}</span>)}
          {dayFills.map((f) => (
            <span key={f.side} className={f.side === "buy" ? "text-pos" : "text-neg"}>
              {f.side === "buy" ? "Mua" : "Bán"} {fmtBoardPrice(f.avg)} ({fmtInt(f.qty)} cp)
            </span>
          ))}
        </div>
        {/* Tay nắm đường lệnh: kéo hoặc phím ↑ ↓ để đổi giá đặt từng bước giá. Vị trí dọc do lớp vẽ đặt (placeHandle) */}
        {draft?.price != null && (
          <button
            ref={handleRef}
            type="button"
            role="slider"
            aria-label={`Đường giá đặt ${word.toLowerCase()} ${d.symbol}: kéo hoặc bấm mũi tên lên xuống để đổi giá`}
            aria-orientation="vertical"
            aria-valuemin={draft.floor}
            aria-valuemax={draft.ceiling}
            aria-valuenow={draft.price}
            aria-valuetext={fmtBoardPrice(draft.price)}
            onPointerDown={(e) => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); }}
            onPointerMove={onDrag}
            onPointerUp={() => { dragging.current = false; }}
            onPointerCancel={() => { dragging.current = false; }}
            onKeyDown={onHandleKey}
            style={{ visibility: "hidden" }}
            className={cx("absolute top-0 right-[70px] z-[3] -mt-[13px] flex h-[26px] cursor-ns-resize touch-none items-center gap-1.5 rounded-md px-2 font-mono text-xs font-semibold whitespace-nowrap tabular-nums shadow-lg select-none before:absolute before:-inset-2 before:content-['']",
              draft.side === "buy" ? "bg-pos text-on-pos" : "bg-neg text-on-neg")}
          >
            <GripHorizontal aria-hidden="true" className="size-3.5" />
            {word} {draft.quantity > 0 && `${fmtInt(draft.quantity)} @ `}{fmtBoardPrice(draft.price)}
          </button>
        )}
      </div>
    </div>
  );
}

/** Nút của thanh công cụ biểu đồ */
export const toolCls = (on: boolean) => cx(
  "h-7 flex-none cursor-pointer rounded px-2 max-sm:h-9 max-sm:px-1.5 max-[23.75rem]:px-1 font-medium whitespace-nowrap transition-colors hover:text-fg disabled:cursor-default disabled:opacity-50",
  on ? "bg-raised text-fg" : "text-muted");
