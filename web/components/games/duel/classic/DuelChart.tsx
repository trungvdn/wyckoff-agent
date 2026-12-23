"use client";

// Biểu đồ của Đấu Trường Nến Mù (#103): nến và khối lượng `lightweight-charts`, khung cố định 80 phiên (không kéo,
// không phóng) nên không trượt khi nến mới chạy ra; mỗi giây thêm một nến bằng `series.update`. Mũi tên đặc cho lệnh của
// người chơi, mũi tên nhỏ màu xanh điện cho lệnh của đối thủ; đường "Giá vốn" khi người chơi đang giữ.
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import { memo, useEffect, useRef } from "react";
import { PaneLabel } from "@/components/dashboard/chartPrimitives";
import { fmtBoardPrice, fmtVolume } from "@/lib/format";
import type { DuelBar } from "@/lib/games/duel";
import type { DuelFill } from "@/lib/games/duelClassic";
import { useTheme } from "@/lib/useTheme";

const DAY = 86400;
const timeOf = (i: number) => ((i + 1) * DAY) as UTCTimestamp;
const indexOf = (t: Time) => (typeof t === "number" ? Math.round(t / DAY - 1) : 0);

type Refs = {
  chart: IChartApi; candles: ISeriesApi<"Candlestick">; volume: ISeriesApi<"Histogram">;
  markers: ISeriesMarkersPluginApi<Time>; color: (n: string) => string;
};

function DuelChartImpl({ bars, cur, mine, foe, entry, lead }: {
  bars: DuelBar[];
  /** Nến cuối đang hiện (0-based) */
  cur: number;
  mine: DuelFill[];
  /** Lệnh đối thủ đã khớp tới nến `cur` */
  foe: DuelFill[];
  /** Giá vốn vị thế đang giữ của người chơi, nghìn đồng */
  entry: number | null;
  /** Số nến đọc trước: vạch "Bắt đầu đấu" nằm sau nến thứ `lead` */
  lead: number;
}) {
  const theme = useTheme();
  const boxRef = useRef<HTMLDivElement>(null);
  const startRef = useRef<HTMLDivElement>(null);
  const refs = useRef<Refs | null>(null);
  const shown = useRef(-1);
  const entryLine = useRef<IPriceLine | null>(null);
  const latest = useRef({ cur, mine, foe, entry });
  useEffect(() => {
    latest.current = { cur, mine, foe, entry };
  });

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const css = getComputedStyle(document.documentElement);
    const color = (name: string) => css.getPropertyValue(`--color-${name}`).trim();
    const font = getComputedStyle(box).fontFamily;
    const label = (t: Time) => `Nến ${indexOf(t) + 1}`;
    const chart = createChart(box, {
      width: box.clientWidth,
      height: box.clientHeight,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" }, textColor: color("muted"), fontFamily: font, fontSize: 11,
        panes: { separatorColor: color("line"), separatorHoverColor: color("line") },
      },
      grid: { vertLines: { color: color("grid") }, horzLines: { color: color("grid") } },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: color("faint"), labelBackgroundColor: color("raised") },
        horzLine: { color: color("faint"), labelBackgroundColor: color("raised") },
      },
      rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.12, bottom: 0.1 } },
      timeScale: { borderColor: color("line"), tickMarkFormatter: label, rightOffset: 0, shiftVisibleRangeOnNewBar: false },
      localization: { locale: "vi-VN", timeFormatter: label },
      handleScroll: false,
      handleScale: false,
    });
    const candles = chart.addSeries(CandlestickSeries, {
      upColor: color("pos"), downColor: color("neg"), wickUpColor: color("pos"), wickDownColor: color("neg"),
      borderVisible: false, priceLineVisible: false, lastValueVisible: true,
      priceFormat: { type: "custom", formatter: fmtBoardPrice, minMove: 0.01 },
    });
    const volume = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "custom", formatter: fmtVolume, minMove: 1 }, priceLineVisible: false, lastValueVisible: false,
    }, 1);
    volume.attachPrimitive(new PaneLabel("Khối lượng", color("faint"), `11px ${font}`));
    const [pricePane, volumePane] = chart.panes();
    pricePane.setStretchFactor(0.78);
    volumePane.setStretchFactor(0.22);
    const markers = createSeriesMarkers(candles, []);
    const place = () => {
      // Khung cố định -0,5..len-0,5 nên ranh giới sau nến `lead` nằm ở lead/len bề rộng vùng vẽ
      const el = startRef.current;
      const w = chart.timeScale().width();
      if (!el || w <= 0) return;
      el.style.display = "block";
      el.style.left = `${(lead / bars.length) * w}px`;
    };
    const fit = () => {
      chart.timeScale().setVisibleLogicalRange({ from: -0.5, to: bars.length - 0.5 });
      place();
    };
    const resize = new ResizeObserver(() => {
      chart.applyOptions({ width: box.clientWidth, height: box.clientHeight });
      fit();
    });
    resize.observe(box);
    refs.current = { chart, candles, volume, markers, color };
    const now = latest.current.cur;
    candles.setData(bars.slice(0, now + 1).map(candle));
    volume.setData(bars.slice(0, now + 1).map((b, i) => vol(b, i, color)));
    shown.current = now;
    fit();
    sync();
    return () => {
      resize.disconnect();
      chart.remove();
      refs.current = null;
      entryLine.current = null;
      shown.current = -1;
    };
    // sync chỉ đọc ref
     
  }, [bars, theme, lead]);

  /** Mũi tên lệnh và đường giá vốn theo trạng thái mới nhất. */
  function sync() {
    const r = refs.current;
    if (!r) return;
    const { mine: m, foe: f, entry: e } = latest.current;
    const items: SeriesMarker<Time>[] = [];
    for (const x of f) {
      const buy = x.side === "BUY";
      items.push({
        time: timeOf(x.i), position: buy ? "belowBar" : "aboveBar", shape: buy ? "arrowUp" : "arrowDown",
        color: r.color("game-duel"), size: 0.7, text: buy ? "ĐT B" : "ĐT S",
      });
    }
    for (const x of m) {
      const buy = x.side === "BUY";
      items.push({
        time: timeOf(x.i), position: buy ? "belowBar" : "aboveBar", shape: buy ? "arrowUp" : "arrowDown",
        color: buy ? r.color("pos") : r.color("neg"), size: 1.4,
        text: `${buy ? "B" : x.side === "SETTLE" ? "TT" : "S"} ${fmtBoardPrice(x.price)}`,
      });
    }
    items.sort((a, b) => (a.time as number) - (b.time as number));
    r.markers.setMarkers(items);
    if (e != null && !entryLine.current) {
      entryLine.current = r.candles.createPriceLine({
        price: e, color: r.color("medal-gold"), lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: "Giá vốn",
      });
    } else if (e != null && entryLine.current) {
      entryLine.current.applyOptions({ price: e });
    } else if (e == null && entryLine.current) {
      r.candles.removePriceLine(entryLine.current);
      entryLine.current = null;
    }
  }

  useEffect(() => {
    const r = refs.current;
    if (!r) return;
    if (cur < shown.current) {        // tái đấu: vẽ lại từ đầu
      r.candles.setData(bars.slice(0, cur + 1).map(candle));
      r.volume.setData(bars.slice(0, cur + 1).map((b, i) => vol(b, i, r.color)));
      shown.current = cur;
    }
    while (shown.current < cur) {
      const k = shown.current + 1;
      r.candles.update(candle(bars[k], k));
      r.volume.update(vol(bars[k], k, r.color));
      shown.current = k;
    }
    r.chart.timeScale().setVisibleLogicalRange({ from: -0.5, to: bars.length - 0.5 });
    sync();
     
  }, [cur, mine, foe, entry, bars]);

  return (
    <div className="relative h-full w-full">
      <div
        ref={boxRef}
        role="img"
        aria-label={`Biểu đồ ${cur + 1} nến ngày và khối lượng, giá đóng cửa gần nhất ${fmtBoardPrice(bars[cur]?.c)}`}
        className="h-full w-full"
      />
      {/* Ranh giới Nến 20: vạch dọc phát sáng, vị trí do biểu đồ tính (cố định vì khung luôn đủ 80 nến) */}
      <div ref={startRef} aria-hidden className="pointer-events-none absolute top-0 bottom-6 z-[1] hidden w-px -translate-x-1/2 bg-game-duel shadow-[0_0_10px_var(--color-game-duel)]">
        <span className="absolute bottom-1 left-1.5 rounded-sm border border-game-duel/50 bg-bg/85 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wide whitespace-nowrap text-game-duel">
          NẾN {lead} · BẮT ĐẦU ĐẤU
        </span>
      </div>
    </div>
  );
}

/** Đồng hồ vẽ lại trận mỗi giây; memo để biểu đồ chỉ cập nhật khi nến hay lệnh đổi. */
export const DuelChart = memo(DuelChartImpl);

function candle(b: DuelBar, i: number) {
  return { time: timeOf(i), open: b.o, high: b.h, low: b.l, close: b.c };
}

function vol(b: DuelBar, i: number, color: (n: string) => string) {
  return { time: timeOf(i), value: b.v, color: b.c >= b.o ? color("pos-dim") : color("neg-dim") };
}
