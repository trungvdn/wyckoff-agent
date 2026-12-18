"use client";

// Biểu đồ của tab Tổng quan (#85, docs/paper-trading.md#biểu-đồ-cổ-phiếu): nến ngày, khối lượng, dấu mua bán tại phiên
// có lệnh khớp của chính người dùng, đường giá vốn (nhãn bên trái), giá đặt của lệnh chờ, trần, tham chiếu, sàn của phiên áp dụng
// (token --color-ceiling, --color-ref, --color-floor).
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
  type IPriceLine,
  type ISeriesApi,
  type SeriesMarker,
  type Time,
} from "lightweight-charts";
import { useEffect, useRef, useState } from "react";
import { tickLabel, timeToIso } from "@/components/dashboard/chartTime";
import { cx } from "@/components/ui/Card";
import { fmtBoardPrice, fmtDate, fmtInt, fmtVolume } from "@/lib/format";
import { LeftPriceLabels, type LeftLabel } from "./chartLabel";
import { useTheme } from "@/lib/useTheme";
import type { PaperChartData, RealtimeBar, RealtimeCandle } from "@/lib/types";

const RIGHT_GAP = 4;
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
};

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

export function PaperChart({ data: d, realtime }: { data: PaperChartData; realtime?: RealtimeBar | null }) {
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
      priceLineVisible: false, lastValueVisible: false, priceFormat: { type: "custom", formatter: fmtBoardPrice, minMove: 0.01 },
    });
    const volume = chart.addSeries(HistogramSeries, { priceFormat: { type: "custom", formatter: fmtVolume, minMove: 1 }, priceLineVisible: false, lastValueVisible: false }, 1);
    seriesRef.current = { candles, volume, color, applied: false };
    const [pricePane, volumePane] = chart.panes();
    pricePane.setStretchFactor(0.78);
    volumePane.setStretchFactor(0.22);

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
    s.applied = false;
    applyLive(s, d, liveRef.current);
    applyPriceLine(s, d, liveRef.current);

    // Trần, tham chiếu, sàn: đường nét đứt và ô giá trên trục phải cùng một token (--color-ceiling, --color-ref,
    // --color-floor). Đường giá hiện tại (nét đứt, màu theo tham chiếu) trùng chỗ thì ô giá bị ẩn (syncBandLabels).
    const bands: { price: number; line: IPriceLine }[] = [];
    if (d.quote) {
      for (const [price, name, title] of [[d.quote.ceiling, "ceiling", "Trần"], [d.quote.ref, "ref", "TC"], [d.quote.floor, "floor", "Sàn"]] as const) {
        const line = candles.createPriceLine({ price, color: color(name), axisLabelColor: color(name), axisLabelTextColor: color("bg"),
          lineWidth: 1, lineStyle: LineStyle.Dashed, title });
        bands.push({ price, line });
      }
    }
    // Ô giá Trần / Sàn trên trục phải trùng chỗ ô giá hiện tại (vd. đang trần): ẩn ô đó, giữ đường và chữ;
    // tính lại theo toạ độ mỗi khi khung thời gian, kích thước hay nến realtime đổi
    const syncBandLabels = () => {
      if (seriesRef.current !== s) return;    // rAF tới sau khi biểu đồ đã gỡ
      const last = liveRef.current?.bar.c ?? d.bars[d.bars.length - 1].c;
      const y = candles.priceToCoordinate(last);
      for (const b of bands) {
        const by = candles.priceToCoordinate(b.price);
        b.line.applyOptions({ axisLabelVisible: y == null || by == null || Math.abs(by - y) >= AXIS_LABEL_H });
      }
    };
    chart.timeScale().setVisibleLogicalRange(span(presetRef.current, d));
    requestAnimationFrame(syncBandLabels);
    syncRef.current = syncBandLabels;
    return () => {
      if (syncRef.current === syncBandLabels) syncRef.current = null;
      if (seriesRef.current !== s) return;     // biểu đồ đã gỡ cùng lúc (đổi giao diện): không còn gì để gỡ
      for (const b of bands) candles.removePriceLine(b.line);
    };
  }, [marketKey, theme, hasBars]);

  // Lớp phủ của tài khoản: dấu khớp, giá vốn (nét đứt dài), lệnh chờ (nét đứt) kèm chữ ở mép trái vùng giá
  // (LeftPriceLabels, không bao giờ đè giá cuối và nhãn trần, TC, sàn ở trục phải). Gỡ rồi vẽ lại khi số liệu đổi.
  useEffect(() => {
    const s = seriesRef.current;
    const box = boxRef.current;
    if (!s || !box) return;
    const { candles, color } = s;
    const fontFamily = getComputedStyle(box).fontFamily;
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
      left.push({ price: o.price, text: `${o.side === "buy" ? "Mua" : "Bán"} ${fmtBoardPrice(o.price)}`, color: color(tone), textColor: color(`on-${tone}`) });
    }
    const labels = left.length ? new LeftPriceLabels(left, fontFamily) : null;
    if (labels) candles.attachPrimitive(labels);
    return () => {
      if (seriesRef.current !== s) return;     // biểu đồ đã gỡ cùng lúc (mã khác, đổi giao diện): không còn gì để gỡ
      markerPlugin.detach();
      for (const l of lines) candles.removePriceLine(l);
      if (labels) candles.detachPrimitive(labels);
    };
  }, [d, marketKey, theme]);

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
  return (
    <div className="flex flex-col gap-2">
      {/* Hàng 2 của header biểu đồ cao cố định 32px, một hàng: dòng OHLC bên trái cắt bằng … (flex-1 min-w-0 truncate),
          cụm khung thời gian không co (shrink-0): số dài ngắn giữa các mã không đẩy các nút. */}
      <div className="flex h-8 items-center justify-between gap-3">
        <span className="min-w-0 flex-1 truncate font-mono text-[13px] text-fg tabular-nums">
          {/* Lệnh khớp đứng ngay sau ngày: khung hẹp cắt đuôi dòng (…) thì vẫn còn thấy */}
          {d.symbol} · {fmtDate(b.t)}
          {dayFills.map((f) => (
            <span key={f.side} className={f.side === "buy" ? "text-pos" : "text-neg"}>
              {" · "}{f.side === "buy" ? "Mua" : "Bán"} {fmtBoardPrice(f.avg)} ({fmtInt(f.qty)} cp)
            </span>
          ))}
          {" "}· O {fmtBoardPrice(b.o)} H {fmtBoardPrice(b.h)} L {fmtBoardPrice(b.l)} C{" "}
          <span className={onLive ? TONE_CLS[liveTone(live.bar, live.ref)] : undefined}>{fmtBoardPrice(b.c)}</span> · KL {fmtVolume(b.v)}
          {onLive && <span className="text-muted"> · đang hình thành</span>}
        </span>
        <div role="group" aria-label="Khoảng thời gian hiển thị" className="flex shrink-0 gap-1">
          {PRESETS.map((o) => (
            <button
              key={o.id}
              type="button"
              aria-pressed={preset === o.id}
              onClick={() => selectPreset(o.id)}
              className={cx("h-8 cursor-pointer rounded-md border px-2.5 text-[13px] transition-colors",
                preset === o.id ? "border-pos bg-pos-soft font-semibold text-pos-hover" : "border-line-strong text-fg-2 hover:border-muted")}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>
      <div
        ref={boxRef}
        role="img"
        aria-label={`Biểu đồ nến ngày ${d.symbol}, ${n} phiên, kèm khối lượng, dấu lệnh khớp của bạn, giá vốn, lệnh chờ, trần, tham chiếu và sàn.`}
        className="paper-canvas relative h-[352px] w-full overflow-hidden rounded-lg font-mono sm:h-[412px]"
      />
      {/* Chân biểu đồ một hàng cao cố định 24px: ký hiệu bên trái (hẹp thì cắt), dòng nguồn bên phải không co */}
      <div className="flex h-6 items-center justify-between gap-4 overflow-hidden text-xs whitespace-nowrap text-muted">
        <ul aria-label="Chú thích biểu đồ" className="m-0 flex min-w-0 list-none items-center gap-4 overflow-hidden p-0">
          <li className="flex items-center gap-1.5"><span aria-hidden="true" className="w-4 border-t border-dashed border-fg-2" />Giá vốn</li>
          <li className="flex items-center gap-1.5"><span aria-hidden="true" className="w-4 border-t border-dashed border-pos" />Lệnh chờ</li>
          <li className="flex items-center gap-1.5"><span aria-hidden="true" className="w-4 border-t border-dashed border-ceiling" />Trần</li>
          <li className="flex items-center gap-1.5"><span aria-hidden="true" className="w-4 border-t border-dashed border-ref" />Tham chiếu</li>
          <li className="flex items-center gap-1.5"><span aria-hidden="true" className="w-4 border-t border-dashed border-floor" />Sàn</li>
        </ul>
        <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer" className="shrink-0 text-faint hover:text-fg-2">
          Biểu đồ: TradingView Lightweight Charts
        </a>
      </div>
    </div>
  );
}
