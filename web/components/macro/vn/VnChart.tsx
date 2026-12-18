"use client";

// Biểu đồ một chỉ số của Vĩ mô Việt Nam (#83, bản nâng cấp 12/2026), kiểu vẽ theo bản chất số liệu (`macroChartKind`):
// lãi suất điều hành bậc thang, tỷ giá vùng, GDP và xuất nhập khẩu cột, cán cân cột hai phía quanh 0, PMI đường quanh
// ngưỡng 50 (trên ngưỡng màu macro, dưới ngưỡng màu macro-low), còn lại đường kèm đường bình quân của khoảng đang xem.
// Theo năm: cột (GDP thêm cột quy mô tỷ USD ở trục trái), năm chưa đủ kỳ tô nhạt.
//
// So sánh (`overlay`: VN-Index, chỉ số khác, bản V3 18/12/2026):
// - Hai chuỗi đều vẽ thành đường (chuỗi chính bậc thang nếu là lãi suất điều hành) để không chuỗi nào che chuỗi kia;
//   chuỗi chính màu `macro`, chuỗi so sánh màu `macro-cmp`.
// - Trục: chung trục phải chỉ khi cùng đơn vị, cùng họ số liệu và cùng cỡ số (`macroSharedAxis`, V5): PMI và VN-Index
//   cùng "điểm" nhưng vẫn hai trục; còn lại trục phải cho chuỗi chính, trục trái cho chuỗi so sánh, mỗi trục tự co giãn.
//   Ngưỡng 50 của PMI luôn gắn vào chuỗi PMI (chính hay so sánh) nên nằm đúng trục của PMI.
// - Base 100: cả hai về 100 tại tháng gốc chung do server chọn, chung trục phải.
// - Chú giải bấm để ẩn, hiện từng chuỗi; tooltip bám con trỏ ghi cả hai số. Hai chuỗi khác tần suất (quý so với tháng)
//   thì chuỗi so sánh lấy số gần nhất không sau kỳ đang xem (`macroAsOf`) và ghi kỳ thật của số đó.
// Rê chuột: dấu thập tự; lăn chuột phóng to, kéo để dời; `apiRef` cho nút Đặt lại khung, Xuất PNG.
//
// Đổi cỡ khung (V5.1, mở, đóng bảng số liệu, toàn màn hình, đổi cỡ cửa sổ): `ResizeObserver` theo cỡ thật của khung.
// Khoảng đang xem (logical range) được ghi lại mỗi lần người dùng phóng to, kéo; khi khung đổi cỡ: đang xem toàn bộ thì
// vẽ lại toàn bộ, đang phóng to thì giữ đúng khoảng kỳ đó. Trước đây `fixLeftEdge` giữ mép trái và bề rộng mỗi cột khi
// khung hẹp lại, nên các kỳ mới nhất bị đẩy ra khỏi khung bên phải (mở bảng số liệu chỉ còn thấy tới 2023).
import {
  AreaSeries, BaselineSeries, ColorType, CrosshairMode, HistogramSeries, LineSeries, LineStyle, LineType, createChart,
  type AutoscaleInfo, type IChartApi, type ISeriesApi, type SeriesType, type Time,
} from "lightweight-charts";
import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { timeToIso } from "@/components/dashboard/chartTime";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtDec2 } from "@/lib/format";
import {
  macroAsOf, macroAxis, macroAxisUnit, macroChartKind, macroLegend, macroPeriod, macroSharedAxis, macroThreshold, macroValue,
  macroZeroRef,
} from "@/lib/macro";
import type { MacroPoint, MacroSeries } from "@/lib/types";
import { useTheme } from "@/lib/useTheme";

export type ChartApi = { reset: () => void; png: (name: string) => void };

const alpha = (hex: string, a: number) =>
  /^#[0-9a-f]{6}$/i.test(hex) ? `${hex}${Math.round(a * 255).toString(16).padStart(2, "0")}` : hex;

const withZero = (orig: () => AutoscaleInfo | null): AutoscaleInfo | null => {
  const r = orig();
  if (!r?.priceRange) return r;
  return { ...r, priceRange: { minValue: Math.min(0, r.priceRange.minValue), maxValue: Math.max(0, r.priceRange.maxValue) } };
};

const toTime = (p: { period: string }) => (p.period.length === 4 ? `${p.period}-07-01` : p.period) as Time;

/** Ngày cuối tháng của YYYY-MM (mốc của điểm trống khi thiếu số). */
const monthEnd = (ym: string) => {
  const d = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0));
  return d.toISOString().slice(0, 10);
};

/** Thêm điểm trống vào đầu mỗi đoạn thiếu số để đường không nối liền qua tháng không có số. */
function withGaps(data: { time: Time; value: number }[], gaps: { from: string; to: string }[] | undefined): ({ time: Time; value: number } | { time: Time })[] {
  if (!gaps?.length) return data;
  const holes = gaps.map((g) => ({ time: monthEnd(g.from) as Time }));
  return [...data, ...holes].sort((a, b) => String(a.time).localeCompare(String(b.time)));
}

const yearSlots = <T,>(points: MacroPoint[], bar: (p: MacroPoint) => T): (T | { time: Time })[] =>
  points.flatMap((p, k) => [
    ...(k === 0 ? [{ time: `${p.period}-01-01` as Time }] : []),
    bar(p),
    { time: `${p.period}-12-31` as Time },
  ]);

type Hover = { i: number; x: number; y: number; w: number };

const LEGEND_BG = { macro: "bg-macro", "macro-low": "bg-macro-low", "macro-dim": "bg-macro-dim" } as const;

export function VnChart({ data: s, base100, apiRef, className }: {
  data: MacroSeries; base100: boolean; apiRef?: MutableRefObject<ChartApi | null>; className?: string;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<ISeriesApi<SeriesType> | null>(null);
  const overRef = useRef<ISeriesApi<SeriesType> | null>(null);
  const [hover, setHover] = useState<Hover | null>(null);
  const [hidden, setHidden] = useState<{ main: boolean; over: boolean; key: string }>({ main: false, over: false, key: "" });
  const theme = useTheme();
  const year = s.mode === "year";
  const freq = s.freq === "Q" ? "Q" : "M";
  const bar = year ? s.bar : null;
  const over = !year ? s.overlay ?? null : null;
  const rebased = base100 && !!over?.base;
  const sameScale = !!over && !rebased && macroSharedAxis(s, s.points.map((p) => p.value), over, over.points.map((p) => p.value));
  // chuỗi 2–3 điểm: hiện điểm rõ, không vẽ đường bình quân (chưa đủ để nói xu hướng)
  const few = s.points.length <= 3;
  // phép biến đổi: so kỳ trước, cùng kỳ là cột quanh 0; lũy kế, trung bình trượt là đường
  const tk = s.transform?.key;
  const kind = tk ? (tk === "prev" || tk === "yoy" ? "diverging" : "line") : macroChartKind(s);
  const threshold = tk ? null : macroThreshold(s.key);
  const quarterly = s.freq === "Q";
  // ẩn, hiện chuỗi theo cặp đang xem: đổi chuỗi so sánh thì hiện lại cả hai
  const pair = `${s.key}|${over?.key ?? ""}`;
  const hide = hidden.key === pair ? hidden : { main: false, over: false, key: pair };

  useEffect(() => {
    const box = boxRef.current;
    if (!box || !s.points.length) return;
    const css = getComputedStyle(document.documentElement);
    const color = (name: string) => css.getPropertyValue(`--color-${name}`).trim();
    const label = (t: Time) => {
      const iso = timeToIso(t);
      if (year) return iso.slice(5, 7) === "07" ? iso.slice(0, 4) : "";
      return macroPeriod(iso, freq);
    };
    const chart: IChartApi = createChart(box, {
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
      // hai trục khác đơn vị: chữ trục cùng màu chuỗi của trục đó
      rightPriceScale: {
        borderColor: color("line-strong"), scaleMargins: { top: 0.1, bottom: 0.08 },
        ...(over && !rebased && !sameScale ? { textColor: color("macro") } : {}),
      },
      leftPriceScale: {
        visible: !!bar || (!!over && !rebased && !sameScale), borderColor: color("line-strong"), scaleMargins: { top: 0.1, bottom: 0.08 },
        ...(over && !rebased && !sameScale ? { textColor: color("macro-cmp") } : {}),
      },
      timeScale: { borderColor: color("line-strong"), fixLeftEdge: !year, fixRightEdge: !year, tickMarkFormatter: label },
      localization: { locale: "vi-VN", timeFormatter: label },
      handleScroll: { vertTouchDrag: false },
    });
    const macro = color("macro");
    const low = color("macro-low");
    const fmt = (unit: string) => ({ type: "custom", formatter: (v: number) => (rebased ? fmtDec2(v) : macroAxis(v, unit)), minMove: 0.01 } as const);
    const priceFormat = fmt(s.unit);
    const zero = (!tk && macroZeroRef(s.key)) || kind === "diverging";
    // đường tham chiếu (0, ngưỡng 50, bình quân) không hiện nhãn trên trục để không chồng nhãn số cuối; chú giải giải
    // thích nét đứt
    const ref = (price: number, title = "") =>
      ({ price, color: color("line-strong"), lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title } as const);
    const val = (p: MacroPoint) => (rebased ? p.idx ?? null : p.value);
    mainRef.current = null;
    overRef.current = null;

    if (bar) {
      const barFormat = fmt(bar.unit);
      const cols = chart.addSeries(HistogramSeries, { priceScaleId: "left", priceFormat: barFormat, priceLineVisible: false, lastValueVisible: false });
      cols.setData(yearSlots(s.points, (p) => (p.bar == null ? { time: toTime(p) } : { time: toTime(p), value: p.bar, color: color("macro-bar") })));
      const line = chart.addSeries(LineSeries, {
        color: macro, lineWidth: 2, pointMarkersVisible: true, pointMarkersRadius: 3.5, priceFormat, priceLineVisible: false, lastValueVisible: false,
      });
      line.setData(s.points.map((p) => ({ time: toTime(p), value: p.value, color: color(p.partial ? "macro-dim" : "macro") })));
    } else if (year) {
      const bars = chart.addSeries(HistogramSeries, { priceFormat, priceLineVisible: false, lastValueVisible: false });
      if (zero) bars.createPriceLine(ref(0));
      if (threshold != null) bars.createPriceLine(ref(threshold));
      bars.setData(yearSlots(s.points, (p) => ({
        time: toTime(p), value: p.value,
        color: color(p.partial ? "macro-dim" : kind === "diverging" && p.value < 0 ? "macro-low" : "macro"),
      })));
    } else {
      const pts = s.points.filter((p) => val(p) != null);
      const data = withGaps(pts.map((p) => ({ time: toTime(p), value: val(p) as number })), quarterly ? undefined : s.gaps);
      const common = { priceFormat, priceLineVisible: false, lastValueVisible: true, ...(zero && !rebased ? { autoscaleInfoProvider: withZero } : {}) };
      // so sánh: chuỗi chính là đường (bậc thang nếu là lãi suất điều hành) để không che chuỗi kia
      const k = over ? (kind === "step" || quarterly ? "step" : "line") : kind;
      let main: ISeriesApi<SeriesType>;
      if (k === "column" || k === "diverging") {
        main = chart.addSeries(HistogramSeries, common);
        main.setData(pts.map((p) => ({ time: toTime(p), value: p.value, color: k === "diverging" && p.value < 0 ? low : macro })));
      } else if (k === "threshold" && threshold != null) {
        main = chart.addSeries(BaselineSeries, {
          ...common, baseValue: { type: "price", price: threshold }, lineWidth: 2,
          topLineColor: macro, topFillColor1: alpha(macro, 0.28), topFillColor2: alpha(macro, 0.04),
          bottomLineColor: low, bottomFillColor1: alpha(low, 0.04), bottomFillColor2: alpha(low, 0.28),
        });
        main.setData(data);
      } else if (k === "area") {
        main = chart.addSeries(AreaSeries, {
          ...common, lineColor: macro, topColor: alpha(macro, 0.24), bottomColor: alpha(macro, 0.02), lineWidth: 2,
          crosshairMarkerBorderColor: color("surface"), crosshairMarkerBackgroundColor: macro,
        });
        main.setData(data);
      } else {
        // chuỗi quý: bậc thang kèm điểm ở đúng kỳ có số, không nối thẳng như thể có số các tháng giữa quý
        main = chart.addSeries(LineSeries, {
          ...common, color: macro, lineWidth: 2, lineType: k === "step" ? LineType.WithSteps : LineType.Simple,
          pointMarkersVisible: quarterly || few, pointMarkersRadius: few ? 4 : 3,
        });
        main.setData(data);
      }
      mainRef.current = main;
      if (zero && !rebased) main.createPriceLine(ref(0));
      if (threshold != null && !rebased) main.createPriceLine(ref(threshold));
      if (rebased) main.createPriceLine(ref(100));
      else if (!over && k === "line" && !few && s.stats?.avg != null) main.createPriceLine(ref(s.stats.avg));
      if (over) {
        const o = chart.addSeries(LineSeries, {
          color: color("macro-cmp"), lineWidth: 2, priceScaleId: rebased || sameScale ? "right" : "left", priceFormat: fmt(over.unit),
          priceLineVisible: false, lastValueVisible: true,
          lineType: over.key === "vn_refi_rate" || over.freq === "Q" ? LineType.WithSteps : LineType.Simple,
          pointMarkersVisible: over.freq === "Q", pointMarkersRadius: 3,
          crosshairMarkerBorderColor: color("surface"), crosshairMarkerBackgroundColor: color("macro-cmp"),
        });
        o.setData(withGaps(over.points.filter((p) => (rebased ? p.idx : p.value) != null)
          .map((p) => ({ time: toTime(p), value: (rebased ? p.idx : p.value) as number })), over.freq === "Q" ? undefined : over.gaps));
        // ngưỡng của chuỗi so sánh (PMI 50) gắn vào chính chuỗi đó: nằm đúng trục của nó
        const ot = macroThreshold(over.key);
        if (ot != null && !rebased) o.createPriceLine({ ...ref(ot), color: alpha(color("macro-cmp"), 0.6) });
        overRef.current = o;
      }
    }
    // theo năm: ít năm thì chừa chỗ hai bên để cột không phình hết khung (tối thiểu bề rộng của 6 năm)
    const pad = Math.max(0.5, (12 - 2 * s.points.length) / 2);
    const ts = chart.timeScale();
    // khoảng đang xem: `whole` khi đang xem toàn bộ (mới vẽ, Đặt lại khung); phóng to, kéo thì ghi khoảng logical
    const view: { whole: boolean; range: { from: number; to: number } | null; busy: boolean } = { whole: true, range: null, busy: false };
    const fit = () => {
      view.busy = true;
      if (year) ts.setVisibleLogicalRange({ from: -pad, to: 2 * s.points.length + pad });
      else ts.fitContent();
      view.whole = true;
      view.range = null;
      view.busy = false;
    };
    fit();
    // chỉ thay đổi ngay sau thao tác của người dùng (lăn, kéo, chạm) mới là "đang phóng to"; khoảng do biểu đồ tự tính
    // lại khi đổi cỡ, khi vẽ toàn bộ thì bỏ qua
    let userUntil = 0;
    const touch = () => { userUntil = performance.now() + 500; };
    const drag = (e: PointerEvent) => { if (e.buttons) touch(); };
    const onRange = (r: { from: number; to: number } | null) => {
      if (view.busy || !r || performance.now() > userUntil) return;
      view.range = { from: r.from, to: r.to };
      view.whole = false;
    };
    ts.subscribeVisibleLogicalRangeChange(onRange);
    // khoảng thời gian đang hiện ghi vào thuộc tính của khung: test giao diện đọc để kiểm khoảng trước và sau đổi cỡ
    const onTime = (r: { from: Time; to: Time } | null) => {
      if (!r) return;
      box.dataset.from = timeToIso(r.from).slice(0, 7);
      box.dataset.to = timeToIso(r.to).slice(0, 7);
    };
    ts.subscribeVisibleTimeRangeChange(onTime);
    box.addEventListener("wheel", touch, { passive: true });
    box.addEventListener("pointerdown", touch);
    box.addEventListener("pointermove", drag);
    chart.subscribeCrosshairMove((param) => {
      if (!param.point || param.time === undefined) return setHover(null);
      const iso = timeToIso(param.time);
      // thời điểm chỉ có chuỗi so sánh (tháng giữa quý): lấy kỳ gần nhất không sau thời điểm đó của chuỗi chính
      const i = year ? s.points.findIndex((p) => p.period === iso.slice(0, 4))
        : s.points.reduce((hit, p, k) => (p.period.slice(0, 7) <= iso.slice(0, 7) ? k : hit), -1);
      setHover(i >= 0 ? { i, x: param.point.x, y: param.point.y, w: box.clientWidth } : null);
    });
    if (apiRef) apiRef.current = {
      reset: fit,
      png: (name) => {
        chart.takeScreenshot().toBlob((blob) => {
          if (!blob) return;
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = `${name}.png`;
          a.click();
          URL.revokeObjectURL(a.href);
        });
      },
    };
    let size = { w: box.clientWidth, h: box.clientHeight };
    const ro = new ResizeObserver(() => {
      const w = box.clientWidth, h = box.clientHeight;
      if (!w || !h || (w === size.w && h === size.h)) return;   // cùng cỡ: không làm gì (tránh vòng lặp đổi cỡ)
      size = { w, h };
      const keep = view.whole ? null : view.range;
      view.busy = true;
      chart.resize(w, h, true);
      if (keep) ts.setVisibleLogicalRange(keep);
      else fit();
      view.busy = false;
    });
    ro.observe(box);
    return () => {
      ro.disconnect();
      ts.unsubscribeVisibleLogicalRangeChange(onRange);
      ts.unsubscribeVisibleTimeRangeChange(onTime);
      box.removeEventListener("wheel", touch);
      box.removeEventListener("pointerdown", touch);
      box.removeEventListener("pointermove", drag);
      if (apiRef) apiRef.current = null;
      mainRef.current = null;
      overRef.current = null;
      chart.remove();
    };
  }, [s, theme, year, freq, bar, over, rebased, sameScale, kind, threshold, quarterly, tk, apiRef, few]);

  // ẩn, hiện chuỗi không dựng lại biểu đồ (giữ khung đang phóng to)
  useEffect(() => {
    mainRef.current?.applyOptions({ visible: !hide.main });
    overRef.current?.applyOptions({ visible: !hide.over });
  }, [hide.main, hide.over, s, over, rebased]);

  const last = s.points.length - 1;
  const p = s.points[hover?.i ?? last];
  const op = p && over ? macroAsOf(over.points, p.period) : null;
  const mainText = (pt: MacroPoint) => (rebased ? fmtDec2(pt.idx) : macroValue(pt.value, s.unit));
  const overText = op ? (rebased ? fmtDec2(op.idx) : macroValue(op.value, over!.unit)) : "—";
  const overNote = op && p && op.period.slice(0, 7) !== p.period.slice(0, 7) ? ` (${macroPeriod(op.period, "M")})` : "";
  const noOverlap = !!over && over.overlap === 0;
  const summary = s.points.length
    ? `Biểu đồ ${s.name} ${year ? "theo năm" : "theo kỳ"}${over ? `, so sánh với ${over.name}` : ""}, ${s.points.length} điểm, từ ${macroPeriod(s.points[0].period, freq)} đến ${macroPeriod(s.points[last].period, freq)}.`
    : `Biểu đồ ${s.name}: chưa có số trong khoảng đã chọn.`;
  const toggle = (which: "main" | "over") => setHidden({ ...hide, [which]: !hide[which] });
  const legend = macroLegend(s.key, tk, kind);
  const zeroLine = ((!tk && macroZeroRef(s.key)) || kind === "diverging") && !rebased && s.key !== "vn_trade_balance" && !legend.length;

  return (
    <div className={cx("flex min-h-0 flex-col gap-2", className)}>
      <div className="flex min-h-5 flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs text-muted">
        {p ? (
          <span className="flex flex-wrap items-baseline gap-x-3 font-mono text-[13px] text-fg tabular-nums" aria-live="polite">
            <span className="font-sans text-xs text-muted">
              {hover ? "Tại con trỏ" : "Cuối khoảng phân tích"} · {p.data_period
                ? `tháng công bố ${macroPeriod(p.period, "M")}, kỳ ${macroPeriod(p.data_period, freq)}`
                : macroPeriod(p.period, freq)}
            </span>
            <span><span aria-hidden="true" className="mr-1 inline-block h-0.5 w-2.5 bg-macro align-middle" />{mainText(p)}</span>
            {p.partial && <span className="font-sans text-muted">({p.count} {freq === "Q" ? "quý" : "tháng"}, chưa đủ năm)</span>}
            {p.annual && <span className="font-sans text-muted">(số cả năm)</span>}
            {bar && <span>{bar.name} {macroValue(p.bar, bar.unit)}</span>}
            {over && (
              <span><span aria-hidden="true" className="mr-1 inline-block h-0.5 w-2.5 bg-macro-cmp align-middle" />{over.name} {overText}<span className="font-sans text-muted">{overNote}</span></span>
            )}
          </span>
        ) : <span />}
        <span>
          {rebased ? `Base 100 = ${macroPeriod(`${over!.base}-01`, "M")}`
            : bar ? `Trục trái: ${macroAxisUnit(bar.unit)} · trục phải: ${macroAxisUnit(s.unit)}`
              : over && !sameScale ? `Trục phải: ${s.name} (${macroAxisUnit(s.unit)}) · trục trái: ${over.name} (${macroAxisUnit(over.unit)})`
                : `${s.transform ? `${s.transform.label} · ` : ""}Đơn vị: ${macroAxisUnit(s.unit)}`}
        </span>
      </div>
      <ul aria-label="Chú giải" className="m-0 flex min-h-5 list-none flex-wrap items-center gap-x-3 gap-y-1 p-0 text-xs text-muted">
        {over ? (
          <>
            {(["main", "over"] as const).map((w) => (
              <li key={w}>
                <button type="button" aria-pressed={!hide[w]} onClick={() => toggle(w)}
                  title={hide[w] ? "Bấm để hiện chuỗi" : "Bấm để ẩn chuỗi"}
                  className={cx("inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md border px-2 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-macro",
                    hide[w] ? "border-line text-faint line-through" : "border-line-strong text-fg-2 hover:text-fg")}>
                  <span aria-hidden="true" className={cx("h-0.5 w-3", w === "main" ? "bg-macro" : "bg-macro-cmp", hide[w] && "opacity-40")} />
                  {w === "main" ? s.name : over.name}
                  <span className="text-faint">{rebased ? "(Base 100)" : w === "over" && !sameScale ? `· trục trái, ${macroAxisUnit(over.unit)}` : w === "main" && !sameScale ? `· trục phải, ${macroAxisUnit(s.unit)}` : ""}</span>
                </button>
              </li>
            ))}
          </>
        ) : (
          <>
            {legend.map((l) => (
              <li key={l.label} className="flex items-center gap-1.5">
                <span aria-hidden="true" className={cx("h-2 w-3 rounded-sm", LEGEND_BG[l.tone], l.shape === "soft" && "opacity-50")} />{l.label}
              </li>
            ))}
            {threshold != null && <li className="flex items-center gap-1.5"><span aria-hidden="true" className="w-3 border-t border-dashed border-line-strong" />Ngưỡng {threshold}</li>}
            {(zeroLine) && <li className="flex items-center gap-1.5"><span aria-hidden="true" className="w-3 border-t border-dashed border-line-strong" />Mốc 0</li>}
            {kind === "line" && !year && !few && s.stats?.avg != null && (
              <li className="flex items-center gap-1.5"><span aria-hidden="true" className="w-3 border-t border-dashed border-line-strong" />Bình quân khoảng đang xem</li>
            )}
          </>
        )}
        {year && (
          <li className="flex items-center gap-1.5"><span aria-hidden="true" className="h-2 w-3 rounded-sm bg-macro-dim" />Năm chưa đủ kỳ</li>
        )}
        {bar && <li className="flex items-center gap-1.5"><span aria-hidden="true" className="h-2 w-3 rounded-sm bg-macro-bar" />{bar.name}</li>}
        <li className="min-w-0 text-faint wide:ml-auto">Lăn chuột để phóng to, kéo để dời · <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer" className="hover:text-fg-2">TradingView</a></li>
      </ul>
      {noOverlap && (
        <p role="status" className="m-0 rounded-md border border-notice-warn/30 bg-notice-warn/10 px-3 py-1.5 text-xs text-fg-2">
          {s.name} và {over!.name} không có kỳ nào cùng có số trong khoảng đang xem. Mở rộng khoảng thời gian để so sánh.
        </p>
      )}
      {s.points.length ? (
        <div className="relative min-h-[260px] w-full flex-1">
          <div ref={boxRef} role="img" aria-label={summary} className="absolute inset-0 overflow-hidden rounded-md font-mono" />
          {hover && p && (
            <div aria-hidden="true"
              className="pointer-events-none absolute z-10 flex min-w-40 flex-col gap-0.5 rounded-md border border-line-strong bg-raised px-2.5 py-1.5 text-xs shadow-md tabular-nums"
              style={{ top: Math.max(4, hover.y - 64), ...(hover.x > hover.w / 2 ? { right: hover.w - hover.x + 12 } : { left: hover.x + 12 }) }}>
              <span className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-1.5 text-fg-2"><span className="h-0.5 w-2.5 bg-macro" />{s.name}</span>
                <span className="font-mono font-semibold text-fg">{mainText(p)}</span>
              </span>
              <span className="text-[11px] text-muted">
                Kỳ {p.data_period ? macroPeriod(p.data_period, freq) : macroPeriod(p.period, freq)}
                {p.published && ` · ${p.published_est ? "công bố dự kiến khoảng" : "công bố"} ${fmtDate(p.published)}`}
              </span>
              {over && (
                <>
                  <span className="mt-1 flex items-center justify-between gap-3">
                    <span className="flex items-center gap-1.5 text-fg-2"><span className="h-0.5 w-2.5 bg-macro-cmp" />{over.name}</span>
                    <span className="font-mono font-semibold text-fg">{overText}</span>
                  </span>
                  <span className="text-[11px] text-muted">{op ? `Kỳ ${macroPeriod(op.period, over.freq === "Q" ? "Q" : "M")}` : "Chưa có số tới kỳ này"}</span>
                </>
              )}
            </div>
          )}
        </div>
      ) : (
        <p className="m-0 flex min-h-[260px] flex-1 items-center justify-center rounded-md border border-dashed border-line text-sm text-muted">
          Chưa có số trong khoảng đã chọn.
        </p>
      )}
      {over && (
        <p className="m-0 text-[11px] text-muted">
          {s.align === "published" ? `Số ${s.name} đặt ở tháng công bố, ${over.name} theo tháng giao dịch: mỗi tháng chỉ dùng số đã công bố tới tháng đó.` : "Hai chuỗi đặt theo kỳ dữ liệu."}{!sameScale && !rebased && " Mỗi trục tự co giãn theo chuỗi của nó nên độ dốc, điểm cắt nhau của hai đường không so trực tiếp được."} Đi cùng chiều không có nghĩa chuỗi này gây ra chuỗi kia.
        </p>
      )}
    </div>
  );
}
