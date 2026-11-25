"use client";

// Biểu đồ của tab Tổng quan (#85, docs/paper-trading.md#biểu-đồ-cổ-phiếu): nến ngày, khối lượng, dấu mua bán tại phiên
// có lệnh khớp của chính người dùng, đường giá vốn, giá đặt của lệnh chờ, trần sàn của phiên áp dụng.
// Nến hôm nay đang hình thành (#89, chỉ admin, nút Trực tiếp bật) vẽ như các phiên khác nhưng màu theo giá tham chiếu:
// từ tham chiếu trở lên xanh, dưới đỏ; chỉ để xem, không vào dữ liệu của tài khoản.
// Component bọc duy nhất gọi thư viện, để sau đổi sang TradingView Advanced Charts mà không sửa phần còn lại của trang.
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type ISeriesApi,
  type SeriesMarker,
  type Time,
} from "lightweight-charts";
import { useEffect, useRef, useState } from "react";
import { tickLabel, timeToIso } from "@/components/dashboard/chartTime";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtInt, fmtPrice, fmtVolume } from "@/lib/format";
import { useTheme } from "@/lib/useTheme";
import type { PaperChartData, RealtimeBar, RealtimeCandle } from "@/lib/types";

const RIGHT_GAP = 4;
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

type Series = { candles: ISeriesApi<"Candlestick">; volume: ISeriesApi<"Histogram">; color: (name: string) => string; applied: boolean };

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

const candleData = (d: PaperChartData) => d.bars.map((b) => ({ time: b.t.slice(0, 10) as Time, open: b.o, high: b.h, low: b.l, close: b.c }));
const volumeData = (d: PaperChartData, color: (name: string) => string) =>
  d.bars.map((b) => ({ time: b.t.slice(0, 10) as Time, value: b.v, color: color(b.c >= b.o ? "pos-dim" : "neg-dim") }));

export function PaperChart({ data: d, realtime }: { data: PaperChartData; realtime?: RealtimeBar | null }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<Series | null>(null);
  const [preset, setPreset] = useState<PresetId>("6m");
  const [hover, setHover] = useState<number | null>(null);
  const theme = useTheme();
  const n = d.bars.length;
  const live = liveCandle(d, realtime);
  const liveRef = useRef(live);
  useEffect(() => {
    liveRef.current = live;   // chạy trước hiệu ứng dựng biểu đồ bên dưới (thứ tự khai báo)
  });

  useEffect(() => {
    const box = boxRef.current;
    if (!box || n === 0) return;
    const css = getComputedStyle(document.documentElement);
    const color = (name: string) => css.getPropertyValue(`--color-${name}`).trim();
    const fontFamily = getComputedStyle(box).fontFamily;
    const chart = createChart(box, {
      width: box.clientWidth,
      height: box.clientHeight,
      layout: { background: { type: ColorType.Solid, color: color("surface") }, textColor: color("muted"), fontFamily, fontSize: 11, attributionLogo: false,
        panes: { separatorColor: color("line-strong"), separatorHoverColor: color("line") } },
      grid: { vertLines: { visible: false }, horzLines: { color: color("grid") } },
      crosshair: { mode: CrosshairMode.Normal, vertLine: { color: color("fg-2"), labelBackgroundColor: color("raised") }, horzLine: { color: color("fg-2"), labelBackgroundColor: color("raised") } },
      rightPriceScale: { borderColor: color("line-strong"), scaleMargins: { top: 0.1, bottom: 0.06 } },
      timeScale: { borderColor: color("line-strong"), rightOffset: RIGHT_GAP, minBarSpacing: 0.5, fixLeftEdge: true, tickMarkFormatter: tickLabel },
      localization: { locale: "vi-VN", timeFormatter: (t: Time) => fmtDate(timeToIso(t)) },
      handleScroll: { vertTouchDrag: false },
    });
    const candles = chart.addSeries(CandlestickSeries, {
      upColor: color("pos"), downColor: color("neg"), wickUpColor: color("pos"), wickDownColor: color("neg"), borderVisible: false,
      priceLineVisible: false, priceFormat: { type: "custom", formatter: fmtPrice, minMove: 0.01 },
    });
    candles.setData(candleData(d));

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
    const markers: SeriesMarker<Time>[] = [...groups.entries()]
      .map(([key, g]) => ({
        time: key.split("|")[0] as Time,
        position: g.side === "buy" ? ("belowBar" as const) : ("aboveBar" as const),
        shape: g.side === "buy" ? ("arrowUp" as const) : ("arrowDown" as const),
        color: color(g.side === "buy" ? "pos" : "neg"),
        text: `${g.side === "buy" ? "Mua" : "Bán"} ${fmtPrice(g.value / g.qty)}`,
      }))
      .sort((a, b) => String(a.time).localeCompare(String(b.time)));
    createSeriesMarkers(candles, markers);

    if (d.avg_cost != null) candles.createPriceLine({ price: d.avg_cost, color: color("fg-2"), lineWidth: 1, lineStyle: LineStyle.Solid, title: "Giá vốn" });
    for (const o of d.pending) {
      candles.createPriceLine({ price: o.price, color: color(o.side === "buy" ? "pos" : "neg"), lineWidth: 1, lineStyle: LineStyle.Dashed, title: `Chờ ${o.side === "buy" ? "mua" : "bán"}` });
    }
    if (d.quote) {
      candles.createPriceLine({ price: d.quote.ceiling, color: color("event"), lineWidth: 1, lineStyle: LineStyle.Dotted, title: "Trần" });
      candles.createPriceLine({ price: d.quote.floor, color: color("event"), lineWidth: 1, lineStyle: LineStyle.Dotted, title: "Sàn" });
    }

    const volume = chart.addSeries(HistogramSeries, { priceFormat: { type: "custom", formatter: fmtVolume, minMove: 1 }, priceLineVisible: false, lastValueVisible: false }, 1);
    volume.setData(volumeData(d, color));
    seriesRef.current = { candles, volume, color, applied: false };
    applyLive(seriesRef.current, d, liveRef.current);
    const [pricePane, volumePane] = chart.panes();
    pricePane.setStretchFactor(0.78);
    volumePane.setStretchFactor(0.22);

    chart.timeScale().setVisibleLogicalRange(span(preset, d));
    chart.subscribeCrosshairMove((param) => {
      const i = param.point && param.logical !== undefined ? Math.round(param.logical) : null;
      setHover(i !== null && i >= 0 && i < n + (liveRef.current ? 1 : 0) ? i : null);
    });
    const ro = new ResizeObserver(() => chart.resize(box.clientWidth, box.clientHeight));
    ro.observe(box);
    chartRef.current = chart;
    return () => {
      ro.disconnect();
      chartRef.current = null;
      seriesRef.current = null;
      chart.remove();
    };
    // preset đổi qua selectPreset, không dựng lại biểu đồ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d, theme, n]);

  // Nến realtime đổi mỗi 3 giây: chỉ cập nhật nến cuối
  const liveKey = live ? `${live.bar.t}|${live.bar.o}|${live.bar.h}|${live.bar.l}|${live.bar.c}|${live.bar.v}|${live.ref}` : "";
  useEffect(() => {
    if (seriesRef.current) applyLive(seriesRef.current, d, liveRef.current);
  }, [liveKey, d]);

  function selectPreset(id: PresetId) {
    setPreset(id);
    chartRef.current?.timeScale().setVisibleLogicalRange(span(id, d));
  }

  if (n === 0) return <p className="m-0 text-sm text-muted">Chưa có dữ liệu giá của {d.symbol}.</p>;
  const onLive = live != null && (hover == null || hover >= n);
  const b = onLive ? live.bar : d.bars[Math.min(hover ?? n - 1, n - 1)];
  const fills = d.fills.filter((f) => f.session_date === b.t.slice(0, 10));
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-[13px] text-fg tabular-nums">
          {d.symbol} · {fmtDate(b.t)} · O {fmtPrice(b.o)} H {fmtPrice(b.h)} L {fmtPrice(b.l)} C{" "}
          <span className={onLive ? TONE_CLS[liveTone(live.bar, live.ref)] : undefined}>{fmtPrice(b.c)}</span> · KL {fmtVolume(b.v)}
          {onLive && <span className="text-muted"> · đang hình thành</span>}
        </span>
        <div role="group" aria-label="Khoảng thời gian hiển thị" className="flex gap-1">
          {PRESETS.map((o) => (
            <button
              key={o.id}
              type="button"
              aria-pressed={preset === o.id}
              onClick={() => selectPreset(o.id)}
              className={cx("h-9 cursor-pointer rounded-md border px-2.5 text-[13px] transition-colors",
                preset === o.id ? "border-pos bg-pos-soft font-semibold text-pos-hover" : "border-line-strong text-fg-2 hover:border-muted")}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>
      {fills.length > 0 && (
        <p className="m-0 text-xs text-muted">
          Lệnh khớp phiên này: {fills.map((f) => `${f.side === "buy" ? "Mua" : "Bán"} ${fmtInt(f.quantity)} cp giá ${fmtPrice(f.price)}`).join("; ")}
        </p>
      )}
      <div
        ref={boxRef}
        role="img"
        aria-label={`Biểu đồ nến ngày ${d.symbol}, ${n} phiên, kèm khối lượng, dấu lệnh khớp của bạn, giá vốn, lệnh chờ, trần và sàn.`}
        className="relative h-[340px] w-full overflow-hidden rounded-lg font-mono sm:h-[400px]"
      />
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span>
          Nét liền: giá vốn · Nét đứt: lệnh chờ · Chấm: trần, sàn phiên áp dụng
          {live && " · Nến hôm nay đang hình thành: xanh từ tham chiếu trở lên, đỏ dưới tham chiếu"}
        </span>
        <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer" className="text-faint hover:text-fg-2 sm:ml-auto">
          Biểu đồ: TradingView Lightweight Charts
        </a>
      </div>
    </div>
  );
}
