"use client";

// Biểu đồ một chỉ số vĩ mô (#83): đường theo tháng (quý với chỉ số theo quý), cột theo năm; năm chưa đủ kỳ tô nhạt.
// Chỉ số có cột (`bar`, GDP): theo năm vẽ cột quy mô (tỷ USD, trục trái) và đường % có điểm (trục phải).
// Màu trung tính (token macro): chiều tăng giảm không mang nghĩa tốt xấu.
import { AreaSeries, ColorType, CrosshairMode, HistogramSeries, LineSeries, LineStyle, LineType, createChart, type AutoscaleInfo, type Time } from "lightweight-charts";
import { useEffect, useRef, useState } from "react";
import { timeToIso } from "@/components/dashboard/chartTime";
import { cx } from "@/components/ui/Card";
import { macroAxis, macroAxisUnit, macroPeriod, macroValue, macroZeroRef } from "@/lib/macro";
import type { MacroPoint, MacroSeries } from "@/lib/types";
import { useTheme } from "@/lib/useTheme";

/** Màu token #RRGGBB kèm độ trong suốt (vùng đổ bóng dưới đường); token không phải hex thì dùng nguyên màu. */
const alpha = (hex: string, a: number) =>
  /^#[0-9a-f]{6}$/i.test(hex) ? `${hex}${Math.round(a * 255).toString(16).padStart(2, "0")}` : hex;

/** Thang giá luôn gồm mốc 0 (tăng trưởng so cùng kỳ, cán cân) để đường tham chiếu 0 hiện trong khung. */
const withZero = (orig: () => AutoscaleInfo | null): AutoscaleInfo | null => {
  const r = orig();
  if (!r?.priceRange) return r;
  return { ...r, priceRange: { minValue: Math.min(0, r.priceRange.minValue), maxValue: Math.max(0, r.priceRange.maxValue) } };
};

/** Mốc thời gian trên trục: năm vẽ ở giữa năm để cột nằm cân. */
const toTime = (p: MacroPoint) => (p.period.length === 4 ? `${p.period}-07-01` : p.period) as Time;

/** Theo năm: chen một điểm trống (whitespace) trước, giữa và sau các cột để cột chỉ chiếm khoảng nửa bước, có khe hở
 *  giữa các năm. Cột thứ k nằm ở chỉ số logic 2k + 1. */
const yearSlots = <T,>(points: MacroPoint[], bar: (p: MacroPoint) => T): (T | { time: Time })[] =>
  points.flatMap((p, k) => [
    ...(k === 0 ? [{ time: `${p.period}-01-01` as Time }] : []),
    bar(p),
    { time: `${p.period}-12-31` as Time },
  ]);

/** `fill`: biểu đồ giãn hết chiều cao còn lại của khung cha (tối thiểu 280px), để khung biểu đồ cao bằng danh sách chỉ số
 *  bên cạnh; không có thì cao cố định 300 / 380px. */
export function MacroChart({ data: s, className, fill }: { data: MacroSeries; className?: string; fill?: boolean }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const theme = useTheme();
  const year = s.mode === "year";
  const freq = s.freq === "Q" ? "Q" : "M";
  const bar = year ? s.bar : null;

  useEffect(() => {
    const box = boxRef.current;
    if (!box || !s.points.length) return;
    const css = getComputedStyle(document.documentElement);
    const color = (name: string) => css.getPropertyValue(`--color-${name}`).trim();
    const label = (t: Time) => {
      const iso = timeToIso(t);
      if (year) return iso.slice(5, 7) === "07" ? iso.slice(0, 4) : "";   // điểm trống giữa các cột không có nhãn
      return macroPeriod(iso, freq);
    };
    const chart = createChart(box, {
      width: box.clientWidth,
      height: box.clientHeight,
      layout: {
        background: { type: ColorType.Solid, color: color("surface") },
        textColor: color("muted"),
        fontFamily: getComputedStyle(box).fontFamily,
        fontSize: 11,
        attributionLogo: false,
      },
      grid: { vertLines: { visible: false }, horzLines: { color: color("grid") } },
      crosshair: {
        mode: CrosshairMode.Magnet,
        vertLine: { color: color("fg-2"), labelBackgroundColor: color("raised") },
        horzLine: { color: color("fg-2"), labelBackgroundColor: color("raised") },
      },
      rightPriceScale: { borderColor: color("line-strong"), scaleMargins: { top: 0.12, bottom: 0.08 } },
      leftPriceScale: { visible: !!bar, borderColor: color("line-strong"), scaleMargins: { top: 0.12, bottom: 0 } },
      // theo năm khung do `fit` đặt (có lề hai bên); ghim mép thì cột cuối dính trục giá
      timeScale: { borderColor: color("line-strong"), fixLeftEdge: !year, fixRightEdge: !year, tickMarkFormatter: label },
      localization: { locale: "vi-VN", timeFormatter: label },
      handleScroll: { vertTouchDrag: false },
    });
    const priceFormat = { type: "custom", formatter: (v: number) => macroAxis(v, s.unit), minMove: 0.01 } as const;
    const zero = macroZeroRef(s.key);
    const zeroLine = { price: 0, color: color("line-strong"), lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: "" } as const;
    if (bar) {
      // cột quy mô ở trục trái (năm chưa có số là điểm trống), đường % có điểm ở trục phải; năm chưa đủ kỳ điểm nhạt
      const barFormat = { type: "custom", formatter: (v: number) => macroAxis(v, bar.unit), minMove: 0.01 } as const;
      const cols = chart.addSeries(HistogramSeries, { priceScaleId: "left", priceFormat: barFormat, priceLineVisible: false, lastValueVisible: false });
      cols.setData(yearSlots(s.points, (p) => (p.bar == null ? { time: toTime(p) } : { time: toTime(p), value: p.bar, color: color("macro-bar") })));
      const line = chart.addSeries(LineSeries, {
        color: color("macro"), lineWidth: 2, pointMarkersVisible: true, pointMarkersRadius: 3.5, priceFormat,
        priceLineVisible: false, lastValueVisible: false,
      });
      line.setData(s.points.map((p) => ({ time: toTime(p), value: p.value, color: color(p.partial ? "macro-dim" : "macro") })));
    } else if (year) {
      const bars = chart.addSeries(HistogramSeries, { priceFormat, priceLineVisible: false, lastValueVisible: false });
      if (zero) bars.createPriceLine(zeroLine);
      bars.setData(yearSlots(s.points, (p) => ({ time: toTime(p), value: p.value, color: color(p.partial ? "macro-dim" : "macro") })));
    } else {
      // Lãi suất điều hành giữ mức tới lần đổi sau: vẽ bậc thang thay vì nối chéo. Vùng đổ bóng nhạt dần xuống đáy khung;
      // chuỗi có mốc 0 thì kẻ đường tham chiếu 0 nét đứt và giữ mốc 0 trong thang giá
      const macro = color("macro");
      const line = chart.addSeries(AreaSeries, {
        lineColor: macro, topColor: alpha(macro, 0.26), bottomColor: alpha(macro, 0.02), lineWidth: 2,
        lineType: s.step ? LineType.WithSteps : LineType.Simple, priceFormat, priceLineVisible: false, lastValueVisible: true,
        crosshairMarkerBorderColor: color("surface"), crosshairMarkerBackgroundColor: macro,
        ...(zero ? { autoscaleInfoProvider: withZero } : {}),
      });
      if (zero) line.createPriceLine(zeroLine);
      line.setData(s.points.map((p) => ({ time: toTime(p), value: p.value })));
    }
    // Theo năm: cột k ở chỉ số logic 2k + 1, khung từ 0 tới 2n để hai mép cách cột đầu, cột cuối bằng nhau
    // (fitContent dồn cột cuối sát trục giá)
    const fit = () =>
      year ? chart.timeScale().setVisibleLogicalRange({ from: -0.5, to: 2 * s.points.length + 0.5 }) : chart.timeScale().fitContent();
    fit();
    chart.subscribeCrosshairMove((param) => {
      const logical = param.point && param.logical !== undefined ? param.logical : null;
      // theo năm: chỉ số logic 2k + 1 là cột k; rê vào khe hở thì lấy cột gần nhất
      const i = logical === null ? null : Math.round(year ? (logical - 1) / 2 : logical);
      setHover(i !== null && i >= 0 && i < s.points.length ? i : null);
    });
    // Tự co giãn theo khung (đổi cỡ cửa sổ, kéo cột bên); tab đang ẩn (`hidden`, rộng 0) thì bỏ qua, hiện lại thì đo lần nữa
    const ro = new ResizeObserver(() => {
      if (!box.clientWidth || !box.clientHeight) return;
      chart.resize(box.clientWidth, box.clientHeight);
      fit();
    });
    ro.observe(box);
    return () => {
      ro.disconnect();
      chart.remove();
    };
  }, [s, theme, year, freq, bar]);

  const p = s.points[hover ?? s.points.length - 1];
  const summary = s.points.length
    ? `Biểu đồ ${s.name} ${year ? "theo năm" : "theo kỳ"}${bar ? `, kèm cột ${bar.name} (${macroAxisUnit(bar.unit)})` : ""}, ${s.points.length} điểm, từ ${macroPeriod(s.points[0].period, freq)} đến ${macroPeriod(s.points[s.points.length - 1].period, freq)}.`
    : `Biểu đồ ${s.name}: chưa có số trong khoảng đã chọn.`;

  return (
    <div className={cx("flex flex-col gap-2", fill && "min-h-0 flex-1", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs text-muted">
        {p ? (
          <span className="font-mono text-[13px] text-fg tabular-nums">
            {macroPeriod(p.period, freq)} · {macroValue(p.value, s.unit)}
            {p.partial && <span className="ml-2 font-sans text-muted">({p.count} {freq === "Q" ? "quý" : "tháng"}, chưa đủ năm)</span>}
            {p.annual && <span className="ml-2 font-sans text-muted">(số cả năm)</span>}
            {bar && <> · {bar.name} {macroValue(p.bar, bar.unit)}</>}
          </span>
        ) : <span />}
        <span>{bar ? `Trục trái: ${macroAxisUnit(bar.unit)} · trục phải: ${macroAxisUnit(s.unit)}` : `Đơn vị trục: ${macroAxisUnit(s.unit)}`}</span>
      </div>
      {s.points.length ? (
        <div ref={boxRef} role="img" aria-label={summary}
          className={cx("w-full overflow-hidden rounded-lg font-mono", fill ? "min-h-[280px] flex-1" : "h-[300px] sm:h-[380px]")} />
      ) : (
        <p className={cx("m-0 flex items-center justify-center rounded-lg border border-dashed border-line text-muted",
          fill ? "min-h-[280px] flex-1" : "h-[300px] sm:h-[380px]")}>
          Chưa có số trong khoảng đã chọn.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        {bar && (
          <ul aria-label="Chú giải" className="m-0 flex list-none flex-wrap gap-x-4 p-0">
            <li className="flex items-center gap-1.5"><span aria-hidden="true" className="h-2 w-3 bg-macro-bar" />{bar.name} ({macroAxisUnit(bar.unit)}, trục trái)</li>
            <li className="flex items-center gap-1.5"><span aria-hidden="true" className="h-0.5 w-3 bg-macro" />{s.name} ({macroAxisUnit(s.unit)}, trục phải)</li>
            <li className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2 rounded-full bg-macro-dim" />Năm chưa đủ kỳ</li>
          </ul>
        )}
        {year && !bar && (
          <ul aria-label="Chú giải" className="m-0 flex list-none flex-wrap gap-x-4 p-0">
            <li className="flex items-center gap-1.5"><span aria-hidden="true" className="h-2 w-3 bg-macro" />Năm đủ kỳ</li>
            <li className="flex items-center gap-1.5"><span aria-hidden="true" className="h-2 w-3 bg-macro-dim" />Năm chưa đủ kỳ trong khoảng</li>
          </ul>
        )}
        <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer" className="text-faint hover:text-fg-2 sm:ml-auto">
          Biểu đồ: TradingView Lightweight Charts
        </a>
      </div>
    </div>
  );
}
