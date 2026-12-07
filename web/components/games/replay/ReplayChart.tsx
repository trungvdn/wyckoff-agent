"use client";

// Biểu đồ nến + khối lượng của Bắt Nhịp Sóng Wyckoff (#103). Dựng một lần cho mỗi kịch bản; nến tương lai thêm bằng
// `series.update` nên tua nến không vẽ lại cả biểu đồ. Trục thời gian chừa sẵn chỗ cho 15 nến tương lai để khung
// không trượt khi tua; phần chưa tua là vùng gạch chéo "Diễn biến tiếp theo" (chỉ là khoảng trống, không có giá).
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineStyle,
  createChart,
  type IChartApi,
  type IPriceLine,
  type IPrimitivePaneRenderer,
  type IPrimitivePaneView,
  type ISeriesApi,
  type ISeriesPrimitive,
  type Logical,
  type SeriesAttachedParameter,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import { memo, useEffect, useRef } from "react";
import { FocusMarker, PaneLabel } from "@/components/dashboard/chartPrimitives";
import { fmtPrice, fmtVolume } from "@/lib/format";
import type { ReplayBar, ReplayScenario } from "@/lib/games/replay";
import { useTheme } from "@/lib/useTheme";

const DAY = 86400;
const timeOf = (i: number) => ((i + 1) * DAY) as UTCTimestamp;
const indexOf = (t: Time) => (typeof t === "number" ? Math.round(t / DAY - 1) : 0);

type Series = { candles: ISeriesApi<"Candlestick">; volume: ISeriesApi<"Histogram">; color: (n: string) => string };

/** Khoảng phiên chưa hiện ở bên phải: nền gạch chéo rất nhạt, nhãn ở giữa khi chưa tua. Không vẽ gì gợi ý hướng giá. */
class FutureZone implements ISeriesPrimitive<Time> {
  private host: SeriesAttachedParameter<Time> | null = null;
  private from = 0;
  private label: string | null = null;
  private readonly views: IPrimitivePaneView[];

  constructor(private readonly to: number, line: string, text: string, font: string) {
    const renderer: IPrimitivePaneRenderer = {
      draw: (target) => {
        const time = this.host?.chart.timeScale();
        if (!time || this.from > this.to) return;
        const half = time.options().barSpacing / 2;
        const x0 = time.logicalToCoordinate(this.from as Logical);
        const x1 = time.logicalToCoordinate(this.to as Logical);
        if (x0 === null || x1 === null) return;
        target.useMediaCoordinateSpace(({ context, mediaSize }) => {
          const left = x0 - half;
          const width = x1 + half - left;
          context.save();
          context.beginPath();
          context.rect(left, 0, width, mediaSize.height);
          context.clip();
          context.globalAlpha = 0.05;
          context.fillStyle = line;
          context.fillRect(left, 0, width, mediaSize.height);
          context.globalAlpha = 0.09;
          context.strokeStyle = line;
          context.lineWidth = 1;
          for (let x = left - mediaSize.height; x < left + width; x += 10) {
            context.beginPath();
            context.moveTo(x, mediaSize.height);
            context.lineTo(x + mediaSize.height, 0);
            context.stroke();
          }
          context.restore();
          context.globalAlpha = 0.55;
          context.strokeStyle = line;
          context.setLineDash([2, 4]);
          context.beginPath();
          context.moveTo(Math.round(left) + 0.5, 0);
          context.lineTo(Math.round(left) + 0.5, mediaSize.height);
          context.stroke();
          context.setLineDash([]);
          if (this.label && width > 90) {
            context.globalAlpha = 0.85;
            context.font = font;
            context.fillStyle = text;
            context.textAlign = "center";
            context.fillText(this.label, left + width / 2, 40);   // dưới nhãn "Phiên hiện tại", tránh các đường giá
          }
          context.globalAlpha = 1;
        });
      },
    };
    this.views = [{ zOrder: () => "bottom", renderer: () => renderer }];
  }

  set(from: number, label: string | null) {
    if (this.from === from && this.label === label) return;
    this.from = from;
    this.label = label;
    this.host?.requestUpdate();
  }

  attached(param: SeriesAttachedParameter<Time>) {
    this.host = param;
  }

  detached() {
    this.host = null;
  }

  paneViews() {
    return this.views;
  }
}

/** Vệt sáng quanh phiên ra quyết định: dải mờ dần hai bên, rộng khoảng 7 nến, nằm dưới nến để không che giá. */
class DecisionSpotlight implements ISeriesPrimitive<Time> {
  private host: SeriesAttachedParameter<Time> | null = null;
  private readonly views: IPrimitivePaneView[];

  constructor(private readonly i: number, color: string) {
    const renderer: IPrimitivePaneRenderer = {
      draw: (target) => {
        const time = this.host?.chart.timeScale();
        if (!time) return;
        const x = time.logicalToCoordinate(this.i as Logical);
        if (x === null) return;
        const half = Math.max(time.options().barSpacing * 3.5, 24);
        target.useMediaCoordinateSpace(({ context, mediaSize }) => {
          const g = context.createLinearGradient(x - half, 0, x + half, 0);
          g.addColorStop(0, "transparent");
          g.addColorStop(0.5, color);
          g.addColorStop(1, "transparent");
          context.fillStyle = g;
          context.fillRect(x - half, 0, half * 2, mediaSize.height);
        });
      },
    };
    this.views = [{ zOrder: () => "bottom", renderer: () => renderer }];
  }

  attached(param: SeriesAttachedParameter<Time>) {
    this.host = param;
  }

  detached() {
    this.host = null;
  }

  paneViews() {
    return this.views;
  }
}

function ReplayChartImpl({ scenario, revealed, decided }: {
  scenario: ReplayScenario;
  /** Số nến tương lai đang hiện (0..15) */
  revealed: number;
  /** Đã chọn hoặc hết giờ: vạch dọc tại nến 35 đổi nhãn, hiện đường giá lúc quyết định */
  decided: boolean;
}) {
  const theme = useTheme();
  const boxRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<Series | null>(null);
  const shownRef = useRef(0);   // số nến tương lai đã vẽ lên biểu đồ
  const focusRef = useRef<FocusMarker | null>(null);
  const zoneRef = useRef<FutureZone | null>(null);
  const decisionLineRef = useRef<IPriceLine | null>(null);
  const pulseRef = useRef<HTMLSpanElement>(null);   // chấm nhấp nháy ở nến cuối đang hiện, đặt vị trí trực tiếp không vẽ lại
  const revealedRef = useRef(revealed);
  const decidedRef = useRef(decided);
  useEffect(() => {
    revealedRef.current = revealed;
    decidedRef.current = decided;
  });

  const n = scenario.initialCandles.length;
  const total = n + scenario.futureCandles.length;

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const css = getComputedStyle(document.documentElement);
    const color = (name: string) => css.getPropertyValue(`--color-${name}`).trim();
    const font = getComputedStyle(box).fontFamily;
    // Trục giá, trục phiên dùng chữ số đều cột (font mono) để số không nhảy khi tua nến
    const axisFont = css.getPropertyValue("--font-mono").trim() || font;
    const label = (t: Time) => `Phiên ${indexOf(t) + 1}`;
    const chart = createChart(box, {
      width: box.clientWidth,
      height: box.clientHeight,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" }, textColor: color("muted"), fontFamily: axisFont, fontSize: 11,
        panes: { separatorColor: color("line"), separatorHoverColor: color("line") },
      },
      grid: { vertLines: { color: color("grid") }, horzLines: { color: color("grid") } },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: color("faint"), labelBackgroundColor: color("raised") },
        horzLine: { color: color("faint"), labelBackgroundColor: color("raised") },
      },
      rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.1, bottom: 0.08 } },
      timeScale: { borderColor: color("line"), tickMarkFormatter: label, rightOffset: 0, shiftVisibleRangeOnNewBar: false },
      localization: { locale: "vi-VN", timeFormatter: label },
      // Trò chơi: không kéo, không phóng để khung luôn chừa chỗ cho nến tương lai
      handleScroll: false,
      handleScale: false,
    });
    const candles = chart.addSeries(CandlestickSeries, {
      upColor: color("pos"), downColor: color("neg"), wickUpColor: color("pos"), wickDownColor: color("neg"),
      borderVisible: false, priceLineVisible: false, lastValueVisible: false,
      priceFormat: { type: "custom", formatter: fmtPrice, minMove: 0.01 },
    });
    const volume = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "custom", formatter: fmtVolume, minMove: 1 }, priceLineVisible: false, lastValueVisible: false,
    }, 1);
    const shown = scenario.futureCandles.slice(0, revealedRef.current);
    const bars = [...scenario.initialCandles, ...shown];
    candles.setData(bars.map((b, i) => candle(b, i)));
    volume.setData(bars.map((b, i) => vol(b, i, color)));
    shownRef.current = shown.length;
    // Vùng giao dịch: hỗ trợ, kháng cự nét đứt, gợi ý cho người mới
    candles.createPriceLine({ price: scenario.resistance, color: color("event"), lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: "Kháng cự" });
    candles.createPriceLine({ price: scenario.support, color: color("event"), lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: "Hỗ trợ" });
    volume.attachPrimitive(new PaneLabel("Khối lượng", color("faint"), `11px ${font}`));
    const zone = new FutureZone(total - 1, color("fg-2"), color("muted"), `600 12px ${font}`);
    candles.attachPrimitive(zone);
    candles.attachPrimitive(new DecisionSpotlight(n - 1, color("game-spotlight")));
    zoneRef.current = zone;
    const focus = new FocusMarker(color("game-accent"), color("bg"), `600 11px ${font}`);
    candles.attachPrimitive(focus);
    focusRef.current = focus;
    const [pricePane, volumePane] = chart.panes();
    pricePane.setStretchFactor(0.76);
    volumePane.setStretchFactor(0.24);
    const fit = () => chart.timeScale().setVisibleLogicalRange({ from: -0.5, to: total - 0.5 });
    fit();
    const resize = new ResizeObserver(() => {
      chart.applyOptions({ width: box.clientWidth, height: box.clientHeight });
      fit();
      requestAnimationFrame(placePulse);
    });
    resize.observe(box);
    chartRef.current = chart;
    seriesRef.current = { candles, volume, color };
    syncOverlay();
    const firstPulse = requestAnimationFrame(placePulse);
    return () => {
      cancelAnimationFrame(firstPulse);
      resize.disconnect();
      chart.remove();
      chartRef.current = seriesRef.current = focusRef.current = zoneRef.current = decisionLineRef.current = null;
    };
    // syncOverlay chỉ đọc ref
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenario, theme, total]);

  /** Đặt chấm nhấp nháy tại giá đóng cửa của nến cuối đang hiện (tọa độ của khung biểu đồ). */
  function placePulse() {
    const s = seriesRef.current;
    const dot = pulseRef.current;
    const chart = chartRef.current;
    if (!s || !dot || !chart) return;
    const k = n - 1 + shownRef.current;
    const bar = k < n ? scenario.initialCandles[k] : scenario.futureCandles[k - n];
    const x = chart.timeScale().logicalToCoordinate(k as Logical);
    const y = s.candles.priceToCoordinate(bar.c);
    if (x === null || y === null) {
      dot.style.visibility = "hidden";
      return;
    }
    dot.style.visibility = "visible";
    dot.style.transform = `translate(${x - 5}px, ${y - 5}px)`;
  }

  /** Nhãn vạch phiên 35, vùng chưa tua và đường giá lúc quyết định theo trạng thái hiện tại. */
  function syncOverlay() {
    const s = seriesRef.current;
    if (!s) return;
    const isDecided = decidedRef.current;
    const shownNow = revealedRef.current;
    focusRef.current?.set({ i: n - 1, label: isDecided ? "Điểm ra quyết định của bạn" : "Phiên hiện tại" });
    zoneRef.current?.set(n + shownNow, isDecided ? null : `${scenario.futureCandles.length} phiên tiếp theo`);
    if (isDecided && !decisionLineRef.current) {
      decisionLineRef.current = s.candles.createPriceLine({
        price: scenario.initialCandles[n - 1].c, color: s.color("game-accent"), lineWidth: 1, lineStyle: LineStyle.SparseDotted,
        axisLabelVisible: true, title: "Giá lúc quyết định",
      });
    } else if (!isDecided && decisionLineRef.current) {
      s.candles.removePriceLine(decisionLineRef.current);
      decisionLineRef.current = null;
    }
  }

  // Tua nến: thêm các nến tương lai mới hiện, thu hẹp vùng chưa tua
  useEffect(() => {
    const s = seriesRef.current;
    if (!s) return;
    while (shownRef.current < revealed) {
      const k = shownRef.current;
      const b = scenario.futureCandles[k];
      s.candles.update(candle(b, n + k));
      s.volume.update(vol(b, n + k, s.color));
      shownRef.current = k + 1;
    }
    chartRef.current?.timeScale().setVisibleLogicalRange({ from: -0.5, to: total - 0.5 });
    syncOverlay();
    requestAnimationFrame(placePulse);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealed, decided, scenario, n, total]);

  return (
    <div className="relative h-full w-full">
      <div
        ref={boxRef}
        role="img"
        aria-label={`Biểu đồ nến và khối lượng ${n + revealed} phiên, hỗ trợ ${fmtPrice(scenario.support)}, kháng cự ${fmtPrice(scenario.resistance)}`}
        className="h-full w-full tabular-nums"
      />
      {/* Chấm nhấp nháy ở nến cuối: mắt người chơi luôn biết phiên mới nhất ở đâu */}
      <span ref={pulseRef} aria-hidden className="pointer-events-none invisible absolute top-0 left-0 z-[2] size-2.5">
        <span className="absolute inset-0 rounded-full bg-game-accent opacity-70 motion-safe:animate-ping" />
        <span className="absolute inset-0.5 rounded-full bg-game-accent shadow-[0_0_8px_var(--color-game-accent)]" />
      </span>
    </div>
  );
}

/** Đồng hồ của ván vẽ lại trò chơi mỗi 100 ms; memo để biểu đồ chỉ vẽ lại khi kịch bản, số nến hay trạng thái đổi. */
export const ReplayChart = memo(ReplayChartImpl);

function candle(b: ReplayBar, i: number) {
  return { time: timeOf(i), open: b.o, high: b.h, low: b.l, close: b.c };
}

function vol(b: ReplayBar, i: number, color: (n: string) => string) {
  return { time: timeOf(i), value: b.v, color: b.c >= b.o ? color("pos-dim") : color("neg-dim") };
}
