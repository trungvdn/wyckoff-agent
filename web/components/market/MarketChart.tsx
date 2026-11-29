"use client";

// Biểu đồ nến VN-Index: EMA9/21, SMA50/200, khối lượng kèm trung bình, dấu đỉnh và dải xu hướng dưới cùng.
// Toàn bộ số liệu lấy từ API; khung nhìn mặc định 1 năm (6 tháng trên màn hình hẹp).
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type IPrimitivePaneRenderer,
  type IPrimitivePaneView,
  type ISeriesApi,
  type ISeriesPrimitive,
  type SeriesAttachedParameter,
  type Time,
} from "lightweight-charts";
import { ChartCandlestick, SlidersHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PaneLabel, StageStrip } from "@/components/dashboard/chartPrimitives";
import { tickLabel, timeToIso } from "@/components/dashboard/chartTime";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtPct2, fmtPrice, fmtRatio, fmtVolume } from "@/lib/format";
import { useTheme } from "@/lib/useTheme";
import type { MarketOverview } from "@/lib/types";

const RIGHT_GAP = 4;
const NARROW_PX = 560;
const STRIP_MARGIN = 0.18; // phần đáy pane khối lượng chừa cho dải xu hướng

type Span = { from: number; to: number };
type PresetId = "3m" | "6m" | "1y" | "3y" | "all";

const PRESETS: { id: PresetId; label: string; months?: number }[] = [
  { id: "3m", label: "3T", months: 3 },
  { id: "6m", label: "6T", months: 6 },
  { id: "1y", label: "1N", months: 12 },
  { id: "3y", label: "3N", months: 36 },
  { id: "all", label: "Tất cả" },
];

/** Đường chỉ báo bật tắt được ở nút Chỉ báo; mặc định bật hết. */
type LineId = "ema_fast" | "ema_slow" | "sma_fast" | "sma_slow" | "vma";

function presetSpan(id: PresetId, d: MarketOverview): Span {
  const n = d.bars.length;
  const to = n - 1 + RIGHT_GAP;
  const months = PRESETS.find((p) => p.id === id)?.months;
  if (!months) return { from: 0, to };
  const cutoff = new Date(`${d.bars[n - 1].t}T00:00:00Z`);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - months);
  const iso = cutoff.toISOString().slice(0, 10);
  return { from: Math.max(d.bars.findIndex((b) => b.t >= iso), 0), to };
}

/** Đường nét đứt mảnh ngang pane giá tại mốc đảo chiều (SMA nhanh hiện tại), nhãn ở lề trái.
 *  Nối với thẻ "Điều kiện đảo chiều" bên phải; con số do API trả, chỉ vẽ. */
class ReversalLine implements ISeriesPrimitive<Time> {
  private series: ISeriesApi<"Candlestick"> | null = null;
  private readonly views: IPrimitivePaneView[];

  constructor(private readonly price: number, text: string, color: string, font: string, bg: string) {
    const renderer: IPrimitivePaneRenderer = {
      draw: (target) => {
        const y = this.series?.priceToCoordinate(this.price);
        if (y == null) return;
        target.useMediaCoordinateSpace(({ context, mediaSize }) => {
          context.save();
          context.strokeStyle = color;
          context.lineWidth = 1;
          context.setLineDash([4, 4]);
          context.beginPath();
          context.moveTo(0, y);
          context.lineTo(mediaSize.width, y);
          context.stroke();
          context.setLineDash([]);
          context.font = font;
          const w = context.measureText(text).width;
          context.fillStyle = bg;
          context.fillRect(4, y - 17, w + 8, 15);
          context.fillStyle = color;
          context.fillText(text, 8, y - 6);
          context.restore();
        });
      },
    };
    this.views = [{ zOrder: () => "normal", renderer: () => renderer }];
  }

  attached({ series }: SeriesAttachedParameter<Time>) {
    this.series = series as ISeriesApi<"Candlestick">;
  }

  detached() {
    this.series = null;
  }

  paneViews() {
    return this.views;
  }
}

function Dot({ color }: { color: string }) {
  return <span aria-hidden="true" className={cx("size-2 rounded-full", color)} />;
}

function Readout({ d, index, off }: { d: MarketOverview; index: number; off: ReadonlySet<LineId> }) {
  const b = d.bars[index];
  const prev = index > 0 ? d.bars[index - 1] : null;
  const chg = prev ? (b.c / prev.c - 1) * 100 : null;
  const num = "font-mono text-fg tabular-nums";
  const item = (id: LineId | null, dot: string, label: string, value: string) => (
    <li className={cx("flex items-center gap-1.5", id && off.has(id) && "opacity-40")}><Dot color={dot} />{label} <span className={num}>{value}</span></li>
  );
  return (
    <div className="flex flex-col gap-1.5 text-xs text-muted">
      <span className="flex flex-wrap gap-x-3 font-mono text-[13px] text-fg-2 tabular-nums">
        <span className="text-fg">{fmtDate(b.t)}</span>
        <span>O <span className="text-fg">{fmtPrice(b.o)}</span></span>
        <span>H <span className="text-fg">{fmtPrice(b.h)}</span></span>
        <span>L <span className="text-fg">{fmtPrice(b.l)}</span></span>
        <span>C <span className="text-fg">{fmtPrice(b.c)}</span></span>
        {chg != null && <span className={chg >= 0 ? "text-pos" : "text-neg"}>{fmtPct2(chg)}</span>}
      </span>
      <ul aria-label="Chú giải" className="m-0 flex list-none flex-wrap gap-x-5 gap-y-1 p-0">
        {item("ema_fast", "bg-market-ema-fast", `EMA${d.ema_periods[0]}`, fmtPrice(b.ema_fast))}
        {item("ema_slow", "bg-market-ema-slow", `EMA${d.ema_periods[1]}`, fmtPrice(b.ema_slow))}
        {item("sma_fast", "bg-ema-fast", `SMA${d.sma_periods[0]}`, fmtPrice(b.sma_fast))}
        {item("sma_slow", "bg-ema-slow", `SMA${d.sma_periods[1]}`, fmtPrice(b.sma_slow))}
        {item(null, "bg-vol", "KLGD", fmtVolume(b.v))}
        {item("vma", "bg-event", `TB${d.volume_ma_period}`, `${fmtVolume(b.vma)}${b.vma ? ` (×${fmtRatio(b.v / b.vma)})` : ""}`)}
      </ul>
    </div>
  );
}

/** Nút Chỉ báo: danh sách bật tắt các đường trên biểu đồ (chỉ đổi phần vẽ, không đổi số liệu). */
function IndicatorMenu({ d, off, toggle }: { d: MarketOverview; off: ReadonlySet<LineId>; toggle: (id: LineId) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent) {
        if (e.key !== "Escape") return;
        setOpen(false);
        btnRef.current?.focus();   // Esc: trả focus về nút Chỉ báo
      } else if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  const items: { id: LineId; label: string; dot: string }[] = [
    { id: "ema_fast", label: `EMA${d.ema_periods[0]}`, dot: "bg-market-ema-fast" },
    { id: "ema_slow", label: `EMA${d.ema_periods[1]}`, dot: "bg-market-ema-slow" },
    { id: "sma_fast", label: `SMA${d.sma_periods[0]}`, dot: "bg-ema-fast" },
    { id: "sma_slow", label: `SMA${d.sma_periods[1]}`, dot: "bg-ema-slow" },
    { id: "vma", label: `TB${d.volume_ma_period} khối lượng`, dot: "bg-event" },
  ];
  return (
    <div ref={ref} className="relative">
      <button ref={btnRef} type="button" aria-expanded={open} aria-controls="market-indicators" onClick={() => setOpen(!open)}
        className={cx("inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-[13px] font-medium whitespace-nowrap transition-colors sm:h-9",
          open ? "border-pos/50 bg-pos/10 text-fg" : "border-line-strong text-fg-2 hover:border-muted hover:text-fg")}>
        <SlidersHorizontal aria-hidden="true" className="size-4" />
        Chỉ báo
      </button>
      {open && (
        <div id="market-indicators" role="group" aria-label="Đường hiển thị trên biểu đồ"
          className="absolute top-full right-0 z-20 mt-1.5 flex w-56 flex-col gap-0.5 rounded-xl border border-line-strong bg-raised p-1.5 shadow-lg">
          {items.map((x) => (
            <label key={x.id} className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-[13px] text-fg hover:bg-surface">
              <input type="checkbox" checked={!off.has(x.id)} onChange={() => toggle(x.id)} className="size-4 accent-pos" />
              <Dot color={x.dot} />
              {x.label}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

function StripLegend() {
  const item = (cls: string, label: string) => (
    <li className="flex items-center gap-1.5"><span aria-hidden="true" className={cx("h-2 w-3", cls)} />{label}</li>
  );
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      <span>Dải dưới biểu đồ:</span>
      <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0">
        {item("bg-pos", "Tăng")}
        {item("bg-vol", "Đi ngang")}
        {item("bg-neg", "Giảm")}
      </ul>
      {/* Ghi công theo giấy phép Lightweight Charts, thay cho logo nổi vốn che dải xu hướng */}
      <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer" className="text-faint hover:text-fg-2 sm:ml-auto">
        Biểu đồ: TradingView Lightweight Charts
      </a>
    </div>
  );
}

export function MarketChart({ data: d }: { data: MarketOverview }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const expectedRef = useRef<Span | null>(null);  // khung nhìn của nút đang chọn; người dùng zoom / kéo -> bỏ chọn
  const gestureRef = useRef(false);               // đã có thao tác trên biểu đồ (phân biệt với đổi kích thước)
  const [hover, setHover] = useState<number | null>(null);
  const theme = useTheme();   // đổi giao diện (#73): dựng lại biểu đồ với màu mới
  const [preset, setPreset] = useState<PresetId | null>("1y");
  // Đường đang tắt ở nút Chỉ báo; series giữ trong ref để bật tắt mà không dựng lại biểu đồ
  const [off, setOff] = useState<ReadonlySet<LineId>>(() => new Set());
  const offRef = useRef(off);
  const linesRef = useRef<Partial<Record<LineId, ISeriesApi<"Line">>>>({});
  const n = d.bars.length;

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const css = getComputedStyle(document.documentElement);
    const color = (name: string) => css.getPropertyValue(`--color-${name}`).trim();
    const fontFamily = getComputedStyle(box).fontFamily;
    const narrow = box.clientWidth < NARROW_PX;

    const chart = createChart(box, {
      width: box.clientWidth,
      height: box.clientHeight,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },  // nền chuyển sắc của thẻ lộ ra
        textColor: color("muted"),
        fontFamily,
        fontSize: 11,
        attributionLogo: false,
        panes: { separatorColor: color("line-strong"), separatorHoverColor: color("line") },
      },
      grid: { vertLines: { visible: false }, horzLines: { color: color("grid") } },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: color("fg-2"), labelBackgroundColor: color("raised") },
        horzLine: { color: color("fg-2"), labelBackgroundColor: color("raised") },
      },
      rightPriceScale: { borderColor: color("line-strong"), scaleMargins: { top: 0.1, bottom: 0.06 } },
      timeScale: { borderColor: color("line-strong"), rightOffset: RIGHT_GAP, minBarSpacing: 0.1, fixLeftEdge: true, tickMarkFormatter: tickLabel },
      localization: { locale: "vi-VN", timeFormatter: (t: Time) => fmtDate(timeToIso(t)) },
      handleScroll: { vertTouchDrag: false }, // vuốt dọc trên điện thoại vẫn cuộn trang
    });

    const candles = chart.addSeries(CandlestickSeries, {
      upColor: color("pos"),
      downColor: color("neg"),
      wickUpColor: color("pos"),
      wickDownColor: color("neg"),
      borderVisible: false,
      priceLineVisible: false,
      priceFormat: { type: "custom", formatter: fmtPrice, minMove: 0.01 },
    });
    candles.setData(d.bars.map((b) => ({ time: b.t as Time, open: b.o, high: b.h, low: b.l, close: b.c })));
    createSeriesMarkers(candles, [{
      time: d.drawdown.peak_date as Time,
      position: "aboveBar",
      shape: "arrowDown",
      color: color("event"),
      // Màn hình hẹp: nhãn dài bị cắt ở mép, con số đã có trong ô "so với đỉnh"
      text: narrow ? "Đỉnh" : `Đỉnh ${d.drawdown.lookback} phiên ${fmtPrice(d.drawdown.peak)}`,
    }]);

    if (d.trend.kind && d.trend.sma_fast != null) {
      candles.attachPrimitive(new ReversalLine(d.trend.sma_fast, "Mốc đảo chiều", color("fg-2"), `11px ${fontFamily}`, color("surface")));
    }

    const lines: Partial<Record<LineId, ISeriesApi<"Line">>> = {};
    const smaLine = (id: Exclude<LineId, "vma">, name: string, lineWidth: 1 | 2 = 2) => {
      const line = chart.addSeries(LineSeries, { color: color(name), lineWidth, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, visible: !offRef.current.has(id) });
      line.setData(d.bars.flatMap((b) => { const v = b[id]; return v != null ? [{ time: b.t as Time, value: v }] : []; }));
      lines[id] = line;
    };
    smaLine("ema_fast", "market-ema-fast", 1);
    smaLine("ema_slow", "market-ema-slow", 1);
    smaLine("sma_fast", "ema-fast");
    smaLine("sma_slow", "ema-slow");

    const volumeFormat = { type: "custom", formatter: fmtVolume, minMove: 1 } as const;
    const volume = chart.addSeries(HistogramSeries, { priceFormat: volumeFormat, priceLineVisible: false, lastValueVisible: false }, 1);
    volume.setData(d.bars.map((b) => ({ time: b.t as Time, value: b.v, color: color(b.c >= b.o ? "pos-dim" : "neg-dim") })));
    volume.priceScale().applyOptions({ scaleMargins: { top: 0.14, bottom: STRIP_MARGIN } });
    volume.attachPrimitive(new PaneLabel("KLGD", color("muted"), `12px ${fontFamily}`));
    const volumeMa = chart.addSeries(LineSeries, { color: color("event"), lineWidth: 1, priceFormat: volumeFormat, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, visible: !offRef.current.has("vma") }, 1);
    volumeMa.setData(d.bars.flatMap((b) => (b.vma ? [{ time: b.t as Time, value: b.vma }] : [])));
    lines.vma = volumeMa;
    linesRef.current = lines;

    const trendColor = { uptrend: color("pos"), downtrend: color("neg"), sideways: color("vol") };
    volume.attachPrimitive(new StageStrip(
      d.trend_segments.map((s) => ({ i0: s.i0, i1: s.i1, label: "", color: trendColor[s.kind], alpha: 1 })),
      color("fg"),
      `600 11px ${fontFamily}`,
    ));

    const [pricePane, volumePane] = chart.panes();
    pricePane.setStretchFactor(0.76);
    volumePane.setStretchFactor(0.24);

    const initial = presetSpan(narrow ? "6m" : "1y", d);
    expectedRef.current = initial;
    gestureRef.current = false;
    chart.timeScale().setVisibleLogicalRange(initial);
    chart.timeScale().subscribeVisibleLogicalRangeChange((r) => {
      if (r && gestureRef.current && expectedRef.current) {
        expectedRef.current = null;
        setPreset(null);
      }
    });
    chart.subscribeCrosshairMove((param) => {
      const i = param.point && param.logical !== undefined ? Math.round(param.logical) : null;
      setHover(i !== null && i >= 0 && i < d.bars.length ? i : null);
    });

    const keepExpected = () => {
      if (expectedRef.current) chart.timeScale().setVisibleLogicalRange(expectedRef.current);
    };
    const ro = new ResizeObserver(() => {
      chart.resize(box.clientWidth, box.clientHeight);
      keepExpected();
    });
    ro.observe(box);
    const settle = requestAnimationFrame(() => {
      keepExpected();
      if (narrow) setPreset("6m");
    });
    const markGesture = () => {
      gestureRef.current = true;
    };
    const gestures = ["wheel", "pointerdown", "touchstart"] as const;
    for (const g of gestures) box.addEventListener(g, markGesture, { capture: true, passive: true });
    let alive = true;
    document.fonts?.ready.then(() => {
      if (alive) chart.applyOptions({ layout: { fontFamily } }); // vẽ lại sau khi font tự host đã tải
    });
    chartRef.current = chart;

    return () => {
      alive = false;
      cancelAnimationFrame(settle);
      for (const g of gestures) box.removeEventListener(g, markGesture, { capture: true });
      ro.disconnect();
      chartRef.current = null;
      chart.remove();
    };
  }, [d, theme]);

  function toggleLine(id: LineId) {
    const next = new Set(off);
    if (next.has(id)) next.delete(id); else next.add(id);
    offRef.current = next;
    setOff(next);
    linesRef.current[id]?.applyOptions({ visible: !next.has(id) });
  }

  function selectPreset(id: PresetId) {
    const span = presetSpan(id, d);
    gestureRef.current = false;
    expectedRef.current = span;
    setPreset(id);
    chartRef.current?.timeScale().setVisibleLogicalRange(span);
  }

  const label = `Biểu đồ nến ${d.symbol}, ${n} phiên, kèm EMA${d.ema_periods[0]}, EMA${d.ema_periods[1]}, SMA${d.sma_periods[0]}, SMA${d.sma_periods[1]}, khối lượng và dải xu hướng. Đóng cửa phiên cuối ${fmtPrice(d.close)}.`;

  return (
    <section aria-labelledby="market-chart-h"
      className="relative isolate flex min-w-0 flex-col gap-3 overflow-hidden rounded-2xl border border-line bg-linear-to-br from-surface to-sunken p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="market-chart-h" className="m-0 flex items-center gap-2.5 text-[15px] font-semibold text-balance">
          <ChartCandlestick aria-hidden="true" className="size-5 text-pos" />
          Biểu đồ ngày
        </h2>
        <div className="flex items-center gap-2 max-sm:w-full">
        <div role="group" aria-label="Khoảng thời gian hiển thị" className="grid grid-cols-5 gap-1 max-sm:flex-1 sm:flex">
          {PRESETS.map((o) => (
            <button
              key={o.id}
              type="button"
              aria-pressed={preset === o.id}
              onClick={() => selectPreset(o.id)}
              className={cx(
                "h-11 cursor-pointer rounded-lg border px-2.5 text-[13px] transition-colors sm:h-9 sm:min-w-10",
                preset === o.id ? "border-pos bg-pos/20 font-semibold text-pos-hover" : "border-line-strong bg-sunken/60 text-fg-2 hover:border-muted",
              )}
            >
              {o.label}
            </button>
          ))}
        </div>
        <IndicatorMenu d={d} off={off} toggle={toggleLine} />
        </div>
      </div>
      <Readout d={d} index={hover ?? n - 1} off={off} />
      <div ref={boxRef} role="img" aria-label={label} className="relative h-[420px] w-full overflow-hidden rounded-lg font-mono sm:h-[500px] wide:h-[560px]" />
      <StripLegend />
    </section>
  );
}
