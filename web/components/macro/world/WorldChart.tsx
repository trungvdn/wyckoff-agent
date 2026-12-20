"use client";

// Biểu đồ tab Chỉ số trang Thế giới: một chuỗi chính và tới 3 chuỗi so sánh, mỗi chuỗi giữ ngày quan sát thật (không
// kéo về cùng ngày, không nội suy). Hai đơn vị khác nhau thì hai trục (phải: chuỗi chính, trái: chuỗi so sánh); Base 100
// thì một trục chung. Đường tham chiếu (0 với chênh lệch, mức đầu khoảng), cao nhất / thấp nhất của chuỗi chính, mốc sự
// kiện tùy chọn (FOMC, CPI, NFP, Fed đổi lãi suất). Kéo để dời, cuộn để phóng to, nút Đặt lại về khung đầy đủ.
import {
  ColorType, CrosshairMode, HistogramSeries, LineSeries, LineStyle, createChart, createSeriesMarkers,
  type IChartApi, type ISeriesApi, type SeriesMarker, type Time,
} from "lightweight-charts";
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { timeToIso } from "@/components/dashboard/chartTime";
import { cx } from "@/components/ui/Card";
import { fmtDate } from "@/lib/format";
import { macroAxis } from "@/lib/macro";
import { worldPeriod, worldValue, type ChartFocus, type WorldPoint, type WorldSeries, type WorldSeriesLine } from "@/lib/macroWorld";
import { useTheme } from "@/lib/useTheme";

export const SERIES_COLOR = ["macro", "macro-cmp", "macro-grp-growth", "macro-grp-price"] as const;
/** Lớp nền của mẫu đường trong chú thích, cùng thứ tự `SERIES_COLOR` (tránh style nội tuyến cho màu). */
export const SERIES_BG = ["bg-macro", "bg-macro-cmp", "bg-macro-grp-growth", "bg-macro-grp-price"] as const;
/** Dải mốc sự kiện sát trục thời gian (px): khi bật Mốc sự kiện, các trục giá chừa đáy đủ dải này cộng 20px đệm để chấm
 *  mốc nằm riêng, không đè lên đường. */
const EVENT_BAND = 22;
const EVENT_GAP = 20;

function shiftDays(iso: string, n: number): string {
  const t = new Date(`${iso}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

/** Điểm gần nhất không sau ngày `iso` (chuỗi tháng so với chuỗi ngày: ngày giữa tháng dùng số tháng trước). */
function atOrBefore(points: WorldPoint[], iso: string): WorldPoint | null {
  let lo = 0, hi = points.length - 1, hit: WorldPoint | null = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid].period <= iso) { hit = points[mid]; lo = mid + 1; } else hi = mid - 1;
  }
  return hit;
}

export interface WorldChartHandle { reset: () => void }

export const WorldChart = forwardRef<WorldChartHandle, {
  data: WorldSeries; base100: boolean; hidden: Set<string>; events: boolean; className?: string;
  /** dạng vẽ chuỗi chính: đường, hoặc cột (chuỗi so sánh luôn là đường) */
  kind?: "line" | "column";
  /** mốc làm nổi (mở từ sự kiện ở Lịch kinh tế): chấm lớn màu nhấn có nhãn, chú thích mặc định ở điểm này */
  focus?: ChartFocus | null;
}>(function WorldChart({ data, base100, hidden, events, className, kind = "line", focus = null }, ref) {
  const boxRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const theme = useTheme();
  const lines = data.series;
  const main = lines[0];
  const useIdx = base100 && lines.some((s) => s.points.some((p) => p.idx != null));

  useImperativeHandle(ref, () => ({ reset: () => chartRef.current?.timeScale().fitContent() }), []);

  // trục phải: chuỗi chính (Base 100: mọi chuỗi đã đưa về 100); trục trái: chuỗi khác đơn vị, hoặc chuỗi tỷ lệ % không
  // đưa về 100 được; đơn vị thứ ba có thang riêng ẩn trục
  const scales = useMemo(() => {
    const out = new Map<string, string>();
    const hasIdx = (s: WorldSeriesLine) => useIdx && s.points.some((p) => p.idx != null);
    const right = useIdx ? "__idx" : main?.unit;
    let left: string | null = null;
    for (const s of lines) {
      const u = hasIdx(s) ? "__idx" : s.unit;
      if (u === right) out.set(s.key, "right");
      else if (left == null || u === left) { left = u; out.set(s.key, "left"); }
      else out.set(s.key, `own-${s.key}`);
    }
    return out;
  }, [lines, main, useIdx]);

  useEffect(() => {
    const box = boxRef.current;
    if (!box || !main || !main.points.length) return;
    const css = getComputedStyle(document.documentElement);
    const color = (n: string) => css.getPropertyValue(`--color-${n}`).trim();
    const daily = data.res === "day" || data.res === "week";
    const label = (t: Time) => {
      const iso = timeToIso(t);
      return daily ? fmtDate(iso) : data.res === "year" ? iso.slice(0, 4) : worldPeriod(iso, data.res === "quarter" ? "Q" : "M");
    };
    const leftUsed = [...scales.values()].includes("left");
    // Mốc sự kiện: chừa đáy cho dải mốc (tính theo chiều cao khung lúc dựng)
    // lề trên chừa chỗ cho chú thích nổi (khoảng 44px, nhiều chuỗi thì cao hơn)
    const topMargin = box.clientHeight > 0 ? Math.min(0.25, (lines.length > 2 ? 64 : 48) / box.clientHeight) : 0.12;
    const bottom = events && box.clientHeight > 0 ? Math.min(0.3, (EVENT_BAND + EVENT_GAP + 8) / box.clientHeight) : 0.08;
    const chart = createChart(box, {
      width: box.clientWidth, height: box.clientHeight,
      layout: { background: { type: ColorType.Solid, color: color("surface") }, textColor: color("fg-2"), fontFamily: getComputedStyle(box).fontFamily, fontSize: 12, attributionLogo: false },
      grid: { vertLines: { visible: false }, horzLines: { color: color("grid") } },
      crosshair: { mode: CrosshairMode.Normal, vertLine: { color: color("fg-2"), labelBackgroundColor: color("raised") }, horzLine: { color: color("fg-2"), labelBackgroundColor: color("raised") } },
      rightPriceScale: { borderColor: color("line-strong"), scaleMargins: { top: topMargin, bottom } },
      leftPriceScale: { visible: leftUsed, borderColor: color("line-strong"), scaleMargins: { top: topMargin, bottom } },
      timeScale: { borderColor: color("line-strong"), fixLeftEdge: true, fixRightEdge: true },
      localization: { locale: "vi-VN", timeFormatter: label },
      handleScroll: { vertTouchDrag: false },
    });
    chartRef.current = chart;
    let primary: ISeriesApi<"Line"> | ISeriesApi<"Histogram"> | null = null;
    lines.forEach((s: WorldSeriesLine, i) => {
      if (hidden.has(s.key) || !s.points.length) return;
      const rebased = useIdx && s.points.some((p) => p.idx != null);
      const val = (p: WorldPoint) => (rebased ? p.idx : p.value);
      const pts = s.points.filter((p) => val(p) != null);
      if (!pts.length) return;
      const unit = rebased ? "" : s.unit;
      const priceFormat = { type: "custom", formatter: (v: number) => (rebased ? macroAxis(v, "chỉ số") : macroAxis(v, unit === "VND" ? "VND" : unit)), minMove: 0.0001 } as const;
      const scaleId = scales.get(s.key) ?? "right";
      // ít điểm (chuỗi quý, khoảng ngắn): hiện chấm ở từng điểm để thấy đâu là số thật
      const line = i === 0 && kind === "column"
        ? chart.addSeries(HistogramSeries, { color: color(SERIES_COLOR[0]), priceScaleId: scaleId, priceFormat, priceLineVisible: false, lastValueVisible: true })
        : chart.addSeries(LineSeries, {
          color: color(SERIES_COLOR[i] ?? "macro"), lineWidth: 2, priceScaleId: scaleId,
          priceFormat, priceLineVisible: false, lastValueVisible: true, title: i === 0 ? "" : s.name,
          crosshairMarkerRadius: 3, pointMarkersVisible: pts.length <= 60, pointMarkersRadius: 2.5,
        });
      line.setData(pts.map((p) => ({ time: p.period as Time, value: val(p) as number })));
      if (i === 0) {
        primary = line;
        const ref = useIdx ? 100 : main.key.includes("10y2y") || main.key.includes("10y3m") ? 0 : null;
        if (ref != null) line.createPriceLine({ price: ref, color: color("line-strong"), lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: "" });
        const st = main.stats;
        if (st && !useIdx) {
          line.createPriceLine({ price: st.max.value, color: color("faint"), lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: false, title: "Cao nhất" });
          line.createPriceLine({ price: st.min.value, color: color("faint"), lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: false, title: "Thấp nhất" });
        }
      }
    });
    for (const v of new Set(scales.values())) {
      if (v.startsWith("own-")) chart.priceScale(v).applyOptions({ visible: false, scaleMargins: { top: 0.15, bottom: Math.max(0.15, bottom) } });
    }
    if (events && primary) {
      // Dải mốc: một chuỗi ẩn trên thang riêng chiếm đúng phần đáy đã chừa; chấm mốc gắn vào chuỗi này ("inBar") nên
      // luôn nằm sát trục thời gian, tách khỏi đường giá.
      const h = box.clientHeight || 420;
      const band = chart.addSeries(LineSeries, {
        priceScaleId: "events-band", lineVisible: false, pointMarkersVisible: false, crosshairMarkerVisible: false,
        lastValueVisible: false, priceLineVisible: false, color: color("surface"),
      });
      chart.priceScale("events-band").applyOptions({ visible: false, scaleMargins: { top: 1 - (EVENT_BAND + 2) / h, bottom: 2 / h } });
      band.setData(main.points.map((p) => ({ time: p.period as Time, value: 0 })));
      const first = main.points[0].period, last = main.points[main.points.length - 1].period;
      // mốc đặt ở điểm gần nhất có số của chuỗi chính (chuỗi tháng: tháng chứa ngày sự kiện)
      const pointOf = (iso: string) => (daily ? atOrBefore(main.points, iso) : main.points.find((p) => p.period >= iso) ?? null);
      const focusAt = focus && focus.date >= first && focus.date <= last ? atOrBefore(main.points, focus.date) ?? pointOf(focus.date) : null;
      const marks: SeriesMarker<Time>[] = data.events
        .filter((e) => e.date >= first && e.date <= last)
        .map((e) => {
          const at = pointOf(e.date);
          if (!at || (focusAt && at.period === focusAt.period)) return null;
          return { time: at.period as Time, position: "inBar" as const, shape: "circle" as const, color: color(e.kind === "policy" ? "notice-warn" : "fg-2"), size: 1 };
        })
        .filter((m): m is NonNullable<typeof m> => !!m);
      if (focusAt) marks.push({ time: focusAt.period as Time, position: "inBar", shape: "circle", color: color("brand"), size: 1.6 });
      marks.sort((a, b) => String(a.time).localeCompare(String(b.time)));
      createSeriesMarkers(band, marks);
    }
    chart.timeScale().fitContent();
    chart.subscribeCrosshairMove((param) => setHover(param.time ? timeToIso(param.time) : null));
    const ro = new ResizeObserver(() => { if (box.clientWidth && box.clientHeight) chart.resize(box.clientWidth, box.clientHeight); });
    ro.observe(box);
    return () => { ro.disconnect(); chart.remove(); chartRef.current = null; };
  }, [data, lines, main, hidden, events, useIdx, scales, theme, kind, focus]);

  if (!main) return null;
  const focusPoint = focus && events ? atOrBefore(main.points, focus.date) : null;
  const at = hover ?? focusPoint?.period ?? main.points[main.points.length - 1]?.period ?? null;
  // sự kiện thuộc điểm đang trỏ: đúng phiên; tuần: 7 ngày kết thúc ở điểm; tháng, quý, năm: cùng kỳ
  const evs = at ? data.events.filter((e) => {
    if (data.res === "day") return e.date === at;
    if (data.res === "week") return e.date <= at && e.date > shiftDays(at, -7);
    if (data.res === "month") return e.date.slice(0, 7) === at.slice(0, 7);
    if (data.res === "quarter") return e.date.slice(0, 4) === at.slice(0, 4) && Math.ceil(Number(e.date.slice(5, 7)) / 3) === Math.ceil(Number(at.slice(5, 7)) / 3);
    return e.date.slice(0, 4) === at.slice(0, 4);
  }) : [];
  const resFreq = data.res === "quarter" ? "Q" : data.res === "month" ? "M" : "D";
  const periodText = (p: WorldPoint, s: WorldSeriesLine) => data.res === "year" ? `Năm ${p.period.slice(0, 4)}`
    : data.res === "week" && p.last_obs ? `tuần đến ${fmtDate(p.last_obs)}` : worldPeriod(p.period, s.freq === "D" ? resFreq : s.freq);
  return (
    <div data-world-chart className={cx("relative flex min-h-0 flex-col", className)}>
      {/* Chú thích theo con trỏ, nổi ở góc trên trái vùng vẽ (lề trên 12% của trục giá chừa chỗ) để biểu đồ được trọn
          chiều cao khung; mỗi chuỗi ghi ngày quan sát thật của nó */}
      <div className="pointer-events-none absolute top-1 left-1 z-10 flex max-w-[calc(100%-80px)] flex-wrap items-start gap-x-5 gap-y-1 rounded-md bg-surface/85 px-2 py-1 text-xs tabular-nums" aria-live="polite">
        {lines.map((s, i) => {
          if (hidden.has(s.key)) return null;
          const p = at ? atOrBefore(s.points, at) : null;
          return (
            <span key={s.key} className="flex flex-col">
              <span className="flex items-center gap-1.5 text-muted">
                <span aria-hidden="true" className={cx("h-0.5 w-3 rounded", SERIES_BG[i])} />{s.name}
              </span>
              <span className="font-mono text-[13px] text-fg">
                {p ? (p.idx != null && useIdx ? `${macroAxis(p.idx, "chỉ số")} (${worldValue(p.value, s.unit, s.key)})` : worldValue(p.value, s.unit, s.key)) : "—"}
                <span className="ml-1.5 font-sans text-xs text-muted">{p ? periodText(p, s) : ""}{p?.partial ? " · tạm tính" : ""}</span>
              </span>
            </span>
          );
        })}
        {focusPoint && at === focusPoint.period && (
          <span className="flex items-center gap-1.5 self-end text-xs font-medium text-brand">
            <span aria-hidden="true" className="size-2 rounded-full bg-brand" />{focus!.label}
          </span>
        )}
        {evs.length > 0 && events && <span className="self-end text-xs text-notice-warn">{evs.map((e) => `${e.label} ${fmtDate(e.date)}`).join(" · ")}</span>}
      </div>
      {main.points.length ? (
        <div ref={boxRef} role="img" aria-label={`Biểu đồ ${lines.map((s) => s.name).join(", ")}, ${main.points.length} điểm từ ${fmtDate(main.points[0].period)} đến ${fmtDate(main.points[main.points.length - 1].period)}`}
          className="min-h-[300px] w-full flex-1 overflow-hidden rounded-lg font-mono" />
      ) : (
        <p className="m-0 flex min-h-[300px] flex-1 items-center justify-center rounded-lg border border-dashed border-line text-sm text-muted">Chưa có số trong khoảng đã chọn.</p>
      )}
    </div>
  );
});
