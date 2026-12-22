"use client";

// Biểu đồ của tab Tài sản, ba cách xem cùng một kỳ: Tài sản (đồng), Hiệu suất (% từ đầu kỳ), Sụt giảm (% so với đỉnh).
// Mọi chuỗi do /api/paper/assets tính. Dưới trục thời gian có dải dấu lệnh khớp (▲ mua, ▼ bán), đặt bằng tọa độ của
// trục nên luôn thẳng hàng với phiên.
import {
  AreaSeries, BaselineSeries, ColorType, CrosshairMode, LineSeries, LineStyle, createChart, type AutoscaleInfo, type IChartApi, type ISeriesApi, type Time,
} from "lightweight-charts";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { tickLabel, timeToIso } from "@/components/dashboard/chartTime";
import { cx } from "@/components/ui/Card";
import { fmtBoardPrice, fmtCompactVnd, fmtDate, fmtInt, fmtMoney, fmtPct2 } from "@/lib/format";
import type { PaperAssetPoint, PaperAssets } from "@/lib/types";
import { useTheme } from "@/lib/useTheme";
import { SIDE } from "../labels";

export type ChartMode = "nav" | "perf" | "drawdown";

const PICK: Record<ChartMode, { own: (p: PaperAssetPoint) => number | null; index: (p: PaperAssetPoint) => number | null; fmt: (x: number | null) => string; name: string }> = {
  nav: { own: (p) => p.nav, index: (p) => p.vnindex, fmt: (x) => fmtMoney(x), name: "tài sản ròng" },
  perf: { own: (p) => p.pct, index: (p) => p.index_pct, fmt: (x) => fmtPct2(x), name: "hiệu suất từ đầu kỳ" },
  drawdown: { own: (p) => p.drawdown_pct, index: (p) => p.index_drawdown_pct, fmt: (x) => fmtPct2(x), name: "mức sụt giảm so với đỉnh" },
};

type Trade = PaperAssets["trades"][number];

export function NavChart({ d, mode, dim }: { d: PaperAssets; mode: ChartMode; dim: boolean }) {
  const theme = useTheme();
  const boxRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<{ chart: IChartApi; own: ISeriesApi<"Area"> | ISeriesApi<"Baseline">; index: ISeriesApi<"Line"> } | null>(null);
  const countRef = useRef(d.series.length);
  const [hover, setHover] = useState<{ i: number; x: number } | null>(null);
  const [marks, setMarks] = useState<{ date: string; x: number }[]>([]);
  const byDay = useMemo(() => {
    const m = new Map<string, Trade[]>();
    for (const t of d.trades) m.set(t.date, [...(m.get(t.date) ?? []), t]);
    return m;
  }, [d.trades]);
  const placeRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    countRef.current = d.series.length;
    placeRef.current = () => {
      const scale = chartRef.current?.chart.timeScale();
      if (!scale) return;
      setMarks([...byDay.keys()].flatMap((date) => {
        const x = scale.timeToCoordinate(date as Time);
        return x == null ? [] : [{ date, x }];
      }));
    };
  }, [d.series, byDay]);

  // Dựng lại khi đổi bộ màu hoặc cách xem (loại chuỗi khác nhau); đổi kỳ, số mới chỉ setData
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const css = getComputedStyle(document.documentElement);
    const color = (name: string) => css.getPropertyValue(`--color-${name}`).trim();
    const chart = createChart(box, {
      width: box.clientWidth,
      height: box.clientHeight,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: color("muted"),
        fontFamily: getComputedStyle(box).fontFamily, fontSize: 11, attributionLogo: false },
      grid: { vertLines: { visible: false }, horzLines: { color: color("grid") } },
      crosshair: { mode: CrosshairMode.Magnet, vertLine: { color: color("muted"), labelBackgroundColor: color("raised") },
        horzLine: { visible: false, labelVisible: false } },
      rightPriceScale: { borderVisible: false, entireTextOnly: true, scaleMargins: { top: 0.08, bottom: 0.08 } },
      timeScale: { borderColor: color("line"), fixLeftEdge: true, fixRightEdge: true, tickMarkFormatter: tickLabel },
      localization: { locale: "vi-VN", timeFormatter: (t: Time) => fmtDate(timeToIso(t)) },
      handleScroll: false,
      handleScale: false,
    });
    const money = mode === "nav";
    const priceFormat = { type: "custom" as const, formatter: (x: number) => (money ? fmtCompactVnd(x) : fmtPct2(x)), minMove: money ? 1 : 0.01 };
    const common = { lineWidth: 2 as const, priceLineVisible: false, lastValueVisible: true, priceFormat };
    const own = money
      ? chart.addSeries(AreaSeries, { ...common, lineColor: color("nav"), topColor: color("nav-fill"), bottomColor: "transparent" })
      : chart.addSeries(BaselineSeries, {
        ...common, baseValue: { type: "price", price: 0 },
        ...(mode === "perf"
          ? { topLineColor: color("nav"), bottomLineColor: color("nav"), topFillColor1: color("nav-fill"), topFillColor2: "transparent", bottomFillColor1: "transparent", bottomFillColor2: color("nav-fill") }
          : { topLineColor: color("neg"), bottomLineColor: color("neg"), topFillColor1: "transparent", topFillColor2: "transparent", bottomFillColor1: color("neg-soft"), bottomFillColor2: color("neg-soft") }),
      });
    if (!money) own.createPriceLine({ price: 0, color: color("line-strong"), lineWidth: 1, lineStyle: LineStyle.Solid, axisLabelVisible: false, title: "" });
    // Sụt giảm không bao giờ dương: chặn trục ở 0 để không có nhãn +1% bị cắt ở mép trên
    if (mode === "drawdown") own.applyOptions({ autoscaleInfoProvider: (base: () => AutoscaleInfo | null) => {
      const r = base();
      return r?.priceRange ? { ...r, priceRange: { ...r.priceRange, maxValue: 0 } } : r;
    } });
    const index = chart.addSeries(LineSeries, { color: color("benchmark"), lineWidth: 2, lineStyle: LineStyle.Dashed,
      priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, priceFormat });
    chart.subscribeCrosshairMove((p) => {
      const i = p.point && p.logical !== undefined ? Math.round(p.logical) : -1;
      const x = i >= 0 && i < countRef.current ? chart.timeScale().logicalToCoordinate(p.logical!) : null;
      setHover(x == null ? null : { i, x });
    });
    const ro = new ResizeObserver(() => {
      if (!box.clientWidth) return;    // tab đang ẩn
      chart.resize(box.clientWidth, box.clientHeight);
      chart.timeScale().fitContent();
      placeRef.current();
    });
    ro.observe(box);
    chartRef.current = { chart, own, index };
    return () => {
      ro.disconnect();
      chartRef.current = null;
      chart.remove();
    };
  }, [theme, mode]);

  useEffect(() => {
    const c = chartRef.current;
    if (!c) return;
    const { own, index } = PICK[mode];
    const line = (f: (p: PaperAssetPoint) => number | null) =>
      d.series.flatMap((p) => { const value = f(p); return value == null ? [] : [{ time: p.date as Time, value }]; });
    c.own.setData(line(own));
    c.index.setData(line(index));
    c.chart.timeScale().fitContent();
    // Trục giá đổi bề rộng theo nhãn sau khi vẽ: đặt dấu lệnh ở khung hình kế tiếp
    const id = requestAnimationFrame(() => placeRef.current());
    return () => cancelAnimationFrame(id);
  }, [d.series, d.trades, mode, theme]);

  const pick = PICK[mode];
  const first = d.series[0], last = d.series[d.series.length - 1];
  const hit = hover ? d.series[hover.i] : undefined;
  const right = hover != null && hover.i > d.series.length / 2;
  // Màn hẹp: ghim tooltip ở góc đối diện điểm đang chạm để không tràn khỏi thẻ
  return (
    <div className={cx("flex min-h-0 flex-1 flex-col transition-opacity", dim && "opacity-60")}>
      <div className="relative min-h-[270px] flex-1 sm:min-h-[340px]">
        <div ref={boxRef} role="img" className="absolute inset-0"
          aria-label={`Biểu đồ ${pick.name} từ ${fmtDate(d.from)} đến ${fmtDate(d.to)}: ${pick.fmt(pick.own(first))} đến ${pick.fmt(pick.own(last))}`} />
        {hit && hover && (
          <div className={cx("pointer-events-none absolute top-1 z-10 flex min-w-44 sm:min-w-52 flex-col gap-0.5 rounded-md border border-line-strong bg-raised px-3 py-2 text-xs shadow-lg", right ? "max-sm:left-0 sm:left-[calc(var(--x)-12px)] sm:-translate-x-full" : "max-sm:right-0 sm:left-[calc(var(--x)+12px)]")}
            style={{ "--x": `${hover.x}px` } as CSSProperties}>
            <span className="font-semibold text-fg">{fmtDate(hit.date)}</span>
            <Line label="Tài khoản" value={pick.fmt(pick.own(hit))} />
            {pick.index(hit) != null && <Line label={mode === "nav" ? "VN-Index quy đổi" : "VN-Index"} value={pick.fmt(pick.index(hit))} />}
            {(byDay.get(hit.date) ?? []).map((t) => (
              <span key={t.symbol + t.side} className={cx("flex justify-between gap-4", t.side === "buy" ? "text-pos" : "text-neg")}>
                <span>{SIDE[t.side]} {fmtInt(t.quantity)} {t.symbol}</span>
                <span className="font-mono tabular-nums">{fmtBoardPrice(t.price)}</span>
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="relative h-5" aria-hidden="true">
        {marks.map(({ date, x }) => {
          const rows = byDay.get(date) ?? [];
          return (
            <span key={date} className="absolute top-1 flex -translate-x-1/2 text-[10px] leading-none" style={{ left: x }}>
              {rows.some((t) => t.side === "buy") && <span className="text-pos">▲</span>}
              {rows.some((t) => t.side === "sell") && <span className="text-neg">▼</span>}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <span className="flex justify-between gap-4 text-muted">
      {label}<span className="font-mono font-medium text-fg tabular-nums">{value}</span>
    </span>
  );
}
