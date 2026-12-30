"use client";

// Biểu đồ phần Chỉ số của trang VN-Index (mockup 28/12/2026), vẽ bằng Lightweight Charts, ba kiểu xem:
// - Đường, Nến: nến ngày của `/api/market` cộng nến tạm của phiên đang chạy, cột khối lượng ở đáy.
// - So sánh HOSE: ba đường % từ cùng phiên gốc (VN-Index, bỏ mã lớn nhất, cổ phiếu trung vị) của `/api/market/structure`.
// Kéo để xem khoảng khác, chụm hai ngón để phóng; con lăn vẫn cuộn trang. Số mới về không đổi khoảng đang xem.
import {
  AreaSeries, CandlestickSeries, ColorType, CrosshairMode, HistogramSeries, LineSeries, TickMarkType, createChart,
  type IChartApi, type ISeriesApi, type LogicalRange, type Time,
} from "lightweight-charts";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { timeToIso } from "@/components/dashboard/chartTime";
import { cx } from "@/components/ui/Card";
import { fmtChangePct, fmtDate, fmtDateShort, fmtPrice, fmtVolume } from "@/lib/format";
import type { MarketWindow } from "@/lib/types";
import { useTheme } from "@/lib/useTheme";

export type IndexMode = "line" | "candle" | "compare";
export type IndexRange = "5D" | "1M" | "3M" | "6M" | "YTD" | "1Y" | "3Y";
export type IndexBar = { t: string; o: number; h: number; l: number; c: number; v: number };

const MONTHS: Partial<Record<IndexRange, number>> = { "1M": 1, "3M": 3, "6M": 6, "1Y": 12, "3Y": 36 };

const tick = (t: Time, type: TickMarkType) => {
  const iso = timeToIso(t);
  return type === TickMarkType.Year ? iso.slice(0, 4) : type === TickMarkType.Month ? `Thg ${iso.slice(5, 7)}` : fmtDateShort(iso);
};

/** Vị trí nến đầu của khung: `Từ đầu năm` lấy cả phiên cuối năm trước (phiên gốc), khung tháng lùi theo lịch. */
function startOf(range: IndexRange, bars: IndexBar[]): number {
  const end = bars[bars.length - 1].t;
  if (range === "5D") return Math.max(0, bars.length - 5);
  if (range === "YTD") return Math.max(0, bars.findIndex((b) => b.t >= `${end.slice(0, 4)}-01-01`) - 1);
  const cut = new Date(`${end}T00:00:00Z`);
  const day = cut.getUTCDate();
  cut.setUTCMonth(cut.getUTCMonth() - MONTHS[range]!);
  if (cut.getUTCDate() !== day) cut.setUTCDate(0);   // 31/08 lùi 6 tháng là 28/02, không tràn sang tháng 3
  const iso = cut.toISOString().slice(0, 10);
  return Math.max(0, bars.findIndex((b) => b.t >= iso));
}

type Series = { id: string; name: string; v: number[]; color: string; dot: string; text: string };

export function compareSeries(w: MarketWindow, largest: string | null): Series[] {
  return [
    { id: "index", name: "VN-Index", v: w.index, color: "index", dot: "bg-index", text: "text-index" },
    ...(w.without_largest ? [{ id: "ex", name: `Bỏ ${largest}`, v: w.without_largest, color: "index-ex", dot: "bg-index-ex", text: "text-index-ex-fg" }] : []),
    { id: "median", name: "Trung vị", v: w.median, color: "index-median", dot: "bg-index-median", text: "text-index-median-fg" },
  ];
}

export function IndexChart({ mode, range, bars, window: w, largest, resetKey, fill = false }: {
  mode: IndexMode; range: IndexRange; bars: IndexBar[]; window: MarketWindow | null; largest: string | null;
  /** Đổi số này để đưa biểu đồ về khung đang chọn */
  resetKey: number;
  /** Cao hết khung chứa ở mọi bề rộng (toàn màn hình); từ 961px luôn cao hết khung chứa */
  fill?: boolean;
}) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const api = useRef<{ chart: IChartApi; series: ISeriesApi<"Area" | "Candlestick" | "Histogram" | "Line">[] } | null>(null);
  const [at, setAt] = useState<number | null>(null);
  const compare = mode === "compare";
  const lines = useMemo(() => (compare && w ? compareSeries(w, largest) : []), [compare, w, largest]);
  const n = compare ? w?.t.length ?? 0 : bars.length;
  const lineCount = lines.length;
  const times = useMemo(() => (compare ? w?.t ?? [] : bars.map((b) => b.t)), [compare, w, bars]);
  const view = useRef<() => void>(() => undefined);
  useEffect(() => {
    view.current = () => {
      const c = api.current?.chart;
      if (!c || !n || !box.current?.clientWidth) return;
      c.priceScale("right").applyOptions({ autoScale: true });
      const from = compare ? 0 : startOf(range, bars);
      c.timeScale().setVisibleLogicalRange({ from: from - 0.5, to: n - 1 + (n - from > 5 ? 1.5 : 0.5) });
    };
  }, [n, compare, range, bars]);

  // Dựng lại khi đổi kiểu xem hoặc bộ màu; đổi số chỉ setData
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const css = getComputedStyle(el);
    const color = (name: string) => css.getPropertyValue(`--color-${name}`).trim();
    const pct = mode === "compare";
    const chart = createChart(el, {
      width: el.clientWidth, height: el.clientHeight,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: color("muted"), fontFamily: css.fontFamily, fontSize: 12, attributionLogo: false },
      grid: { vertLines: { color: color("grid") }, horzLines: { color: color("grid") } },
      crosshair: { mode: CrosshairMode.Normal, vertLine: { color: color("muted"), labelBackgroundColor: color("raised") }, horzLine: { color: color("muted"), labelBackgroundColor: color("raised") } },
      rightPriceScale: { borderVisible: false, entireTextOnly: true, scaleMargins: { top: 0.08, bottom: pct ? 0.08 : 0.24 } },
      timeScale: { borderVisible: false, minBarSpacing: 0.1, tickMarkFormatter: tick },
      localization: { locale: "vi-VN", timeFormatter: (t: Time) => fmtDate(timeToIso(t)) },
      handleScroll: { mouseWheel: false, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { mouseWheel: false, pinch: true, axisPressedMouseMove: true, axisDoubleClickReset: true },
    });
    const priceFormat = { type: "custom" as const, minMove: 0.01, formatter: (x: number) => (pct ? fmtChangePct(x) : fmtPrice(x)) };
    const series: ISeriesApi<"Area" | "Candlestick" | "Histogram" | "Line">[] = [];
    if (pct) {
      const names = lineCount === 3 ? ["index", "index-ex", "index-median"] : ["index", "index-median"];
      for (const c of names) series.push(chart.addSeries(LineSeries, { color: color(c), lineWidth: 2, priceLineVisible: false, priceFormat }));
    } else {
      series.push(mode === "candle"
        ? chart.addSeries(CandlestickSeries, { upColor: color("pos"), downColor: color("neg"), borderVisible: false, wickUpColor: color("pos"), wickDownColor: color("neg"), priceFormat })
        : chart.addSeries(AreaSeries, { lineColor: color("index"), topColor: `${color("index")}55`, bottomColor: `${color("index")}02`, lineWidth: 3, priceLineColor: color("index"), priceFormat }));
      const vol = chart.addSeries(HistogramSeries, { priceScaleId: "volume", lastValueVisible: false, priceLineVisible: false, priceFormat: { type: "volume" } });
      vol.priceScale().applyOptions({ scaleMargins: { top: 0.81, bottom: 0 } });
      series.push(vol);
    }
    chart.subscribeCrosshairMove((p) => setAt(p.logical == null || !p.point ? null : Math.round(p.logical)));
    let width = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (!el.clientWidth) return;              // tab đang ẩn
      const keep: LogicalRange | null = width ? chart.timeScale().getVisibleLogicalRange() : null;
      width = el.clientWidth;
      chart.resize(el.clientWidth, el.clientHeight);
      if (keep) chart.timeScale().setVisibleLogicalRange(keep); else view.current();
    });
    ro.observe(el);
    api.current = { chart, series };
    return () => { ro.disconnect(); api.current = null; chart.remove(); };
  }, [mode, theme, lineCount]);

  useEffect(() => {
    const a = api.current;
    if (!a) return;
    if (compare) {
      lines.forEach((s, i) => a.series[i]?.setData(s.v.map((value, j) => ({ time: w!.t[j] as Time, value }))));
      return;
    }
    const css = getComputedStyle(box.current!);
    const [up, down] = ["pos", "neg"].map((c) => `${css.getPropertyValue(`--color-${c}`).trim()}70`);
    a.series[0].setData(bars.map((b) => (mode === "candle" ? { time: b.t as Time, open: b.o, high: b.h, low: b.l, close: b.c } : { time: b.t as Time, value: b.c })));
    a.series[1].setData(bars.map((b) => ({ time: b.t as Time, value: b.v, color: b.c >= b.o ? up : down })));
  }, [mode, compare, lines, w, bars, theme]);

  // Đưa về khung đang chọn khi đổi khung, kiểu xem, mốc so sánh, hoặc bấm Đặt lại; không chạy khi chỉ có số mới
  useEffect(() => { view.current(); }, [mode, range, w?.id, theme, resetKey, lineCount]);

  const i = at != null && at >= 0 && at < n ? at : n - 1;
  const key = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    const a = api.current;
    if (!step || !a || !n) return;
    e.preventDefault();
    const j = Math.max(0, Math.min(n - 1, i + step));
    a.chart.setCrosshairPosition(compare ? lines[0].v[j] : bars[j].c, times[j] as Time, a.series[0]);
    setAt(j);
  };
  const b = compare ? null : bars[i];
  const field = (label: string, value: ReactNode) => <span className="whitespace-nowrap">{label} <b className="font-semibold text-fg">{value}</b></span>;
  const label = compare
    ? `So sánh từ ${fmtDate(w?.from)}: ${lines.map((s) => `${s.name} ${fmtChangePct(s.v[n - 1])}`).join(", ")}`
    : `Biểu đồ VN-Index, phiên ${fmtDate(b?.t)} đóng cửa ${fmtPrice(b?.c)}`;
  return (
    <div className={cx("flex min-w-0 flex-col gap-1.5 min-[961px]:min-h-0 min-[961px]:flex-1", fill && "min-h-0 flex-1")}>
      {/* Giữ hai dòng ở màn hẹp để đổi số không đẩy biểu đồ */}
      <div className="flex min-h-5 shrink-0 flex-wrap content-start gap-x-3 gap-y-1 text-[13px] text-muted tabular-nums max-sm:min-h-11">
        {compare ? (
          <>
            {at != null && <span>{fmtDate(times[i])}</span>}
            {lines.map((s) => (
              <span key={s.id} className={cx("inline-flex items-center gap-1.5 whitespace-nowrap", s.text)}>
                <span aria-hidden="true" className={cx("size-1.5 rounded-full", s.dot)} />{s.name} <b className="font-semibold text-fg">{fmtChangePct(s.v[i])}</b>
              </span>
            ))}
          </>
        ) : b && <>
          <span>{fmtDate(b.t)}</span>{field("Mở", fmtPrice(b.o))}{field("Cao", fmtPrice(b.h))}{field("Thấp", fmtPrice(b.l))}{field("Đóng", fmtPrice(b.c))}{field("KL", fmtVolume(b.v))}
        </>}
      </div>
      <div ref={box} role="img" tabIndex={0} aria-label={`${label}. Dùng phím mũi tên để xem từng phiên.`} onKeyDown={key}
        onBlur={() => { api.current?.chart.clearCrosshairPosition(); setAt(null); }}
        className={cx("min-w-0 rounded-md focus-visible:outline-2 focus-visible:outline-index", fill ? "min-h-0 flex-1" : "h-[330px] min-[961px]:h-auto min-[961px]:min-h-0 min-[961px]:flex-1")} />
    </div>
  );
}
