"use client";

// Khung biểu đồ của tab Đặt lệnh: ô tìm mã, giá, badge Trực tiếp và biểu đồ. Tự hỏi giá trực tiếp và giữ cache biểu đồ, tách
// khỏi PaperOverviewView nên mỗi lần giá đổi (3 giây) chỉ khung này vẽ lại, không kéo theo Danh mục, lệnh và form Đặt lệnh.
// Thư viện biểu đồ (lightweight-charts) nằm ở gói JS riêng, tải song song với nến; form hiện trước, không chờ gói này.
import dynamic from "next/dynamic";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { LiveBadge } from "@/components/dashboard/LiveQuote";
import { errMessage } from "@/components/portfolio/orderFormBits";
import { SymbolSearch, loadSymbols } from "@/components/search/SymbolSearch";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { getPaperChart } from "@/lib/api";
import { dayTone } from "@/lib/dayTone";
import { fmtBoardPrice, fmtPct2, fmtRate } from "@/lib/format";
import type { PaperChartData, RealtimeBar, SymbolItem } from "@/lib/types";
import { useFlash } from "@/lib/useFlash";
import { quoteState } from "@/lib/livePrice";
import { useRealtime } from "@/lib/useRealtime";
import type { QuickPanel } from "@/lib/quick";
import { idleQueue } from "@/lib/whenIdle";
import { LoadError } from "./LoadError";
import { usePaperTrial } from "./PaperHeader";
import { QuickAnalysis, QuickButtons } from "./quick/QuickAnalysis";
import type { DraftStore } from "./orderDraft";
import type { QuoteStore } from "./shownQuote";

/** Giữ chỗ đúng thanh công cụ 36px và vùng nến của PaperChart nên biểu đồ hiện ra không đẩy gì. */
function ChartSkeleton() {
  return (
    <div role="status" className="flex h-full flex-col">
      <span className="sr-only">Đang tải biểu đồ…</span>
      <div className="flex h-9 flex-none items-center gap-2 border-b border-line px-3 max-sm:h-11"><Skeleton className="h-5 w-40" /><Skeleton className="h-5 w-24" /></div>
      <div className="min-h-0 flex-1 p-3"><Skeleton className="h-full" /></div>
    </div>
  );
}

const loadPaperChart = () => import("./PaperChart").then((m) => m.PaperChart);
const PaperChart = dynamic(loadPaperChart, { ssr: false, loading: ChartSkeleton });

/** Tên công ty theo mã (danh sách tải một lần, dùng chung với ô tìm mã); chưa có thì null. */
function useCompanyName(symbol: string): string | null {
  const [items, setItems] = useState<SymbolItem[] | null>(null);
  useEffect(() => {
    let alive = true;
    loadSymbols().then((x) => { if (alive) setItems(x); }).catch(() => { /* không có tên: chỉ hiện mã */ });
    return () => { alive = false; };
  }, []);
  const it = items?.find((x) => x.symbol === symbol);
  return it ? (it.alias ?? it.name) : null;
}

/** Đầu khung biểu đồ, một hàng cao cố định 60px: mã, sàn, Margin, tên công ty; giá lớn và thay đổi; Cao, Thấp của phiên.
 *  Có giá trực tiếp thì lấy theo giá khớp, không thì theo nến cuối. Màn hẹp hơn 1360px (không có cột mã) thêm ô tìm mã. */
function ChartHead({ symbol, chart, rt, dim, marginAllowed, onSelect, badge }: {
  symbol: string; chart: PaperChartData | null; rt: RealtimeBar | null; dim: boolean; marginAllowed: boolean;
  onSelect: (s: string) => void; badge: React.ReactNode;
}) {
  const name = useCompanyName(symbol);
  const q = rt?.quote ?? null;
  const bars = chart?.bars ?? [];
  const last = bars[bars.length - 1];
  const prev = bars.length > 1 ? bars[bars.length - 2].c : null;
  let price: number | null = null, change: number | null = null, pct: number | null = null, high: number | null = null, low: number | null = null;
  if (q) {
    price = q.price; change = q.change; pct = q.change_pct;
    high = rt?.bar?.h ?? last?.h ?? null; low = rt?.bar?.l ?? last?.l ?? null;
  } else if (last) {
    price = last.c; high = last.h; low = last.l;
    if (prev != null) { change = last.c - prev; pct = prev ? (change / prev) * 100 : null; }
  }
  // Trần tím, sàn xanh lơ như bảng điện: trong phiên theo giá trực tiếp, ngoài phiên theo phiên cuối do máy chủ tính
  const cls = change == null ? "text-fg" : dayTone(Math.abs(change) < 1e-9 ? 0 : change, q ? quoteState(q) : chart?.day_state);
  const edge = cls === "text-ceiling" || cls === "text-floor";   // giá đang ở trần, sàn: Cao, Thấp bằng giá đó cùng màu
  const flash = useFlash(price);
  // Giá tham chiếu của phiên đang hiện: luồng trực tiếp, không có thì giá đóng cửa phiên trước nến cuối (không dùng
  // tham chiếu của phiên kế tiếp trong `chart.quote`, đó là giá đóng cửa của chính nến cuối)
  const ref = q?.ref ?? prev;
  const vsRef = (x: number | null) => (x == null || ref == null ? "text-fg" : x === price && edge ? cls : Math.abs(x - ref) < 1e-9 ? "text-ref" : x > ref ? "text-pos" : "text-neg");
  const ratio = marginAllowed ? chart?.quote?.margin_ratio_pct ?? 0 : 0;
  const chip = "h-5 flex-none items-center rounded bg-raised px-1.5 text-xs font-medium text-fg-2";
  return (
    // z-10: ô gợi ý mã xổ xuống nằm trên biểu đồ
    <div className="relative z-10 flex h-[60px] flex-none items-center gap-x-4 border-b border-line px-3 short:h-[52px] sm:px-4">
      <div className={cx("flex min-w-0 flex-1 items-center gap-x-4 transition-opacity duration-150 xl:gap-x-6", dim && "opacity-50")} aria-label={`Giá ${symbol}`} role="group">
        <div className="flex min-w-0 flex-col">
          <h2 id="paper-chart-h" className="m-0 flex items-center gap-1.5 whitespace-nowrap">
            <span className="text-lg leading-6 font-bold text-fg">{symbol}</span>
            {chart?.quote && <span className={cx(chip, "inline-flex max-sm:hidden")}>{chart.quote.exchange}</span>}
            {ratio > 0 && <span title={`Lệnh mua được vay tối đa ${fmtRate(ratio)} giá trị`} className={cx(chip, "hidden xl:inline-flex")}>Margin {fmtRate(ratio)}</span>}
          </h2>
          <span title={name ?? undefined} className="max-w-[230px] truncate text-xs leading-4 text-muted">{name ?? ""}</span>
        </div>
        <div className="flex flex-none items-center gap-x-3 font-mono whitespace-nowrap tabular-nums">
          <span key={flash.key} className={cx("rounded px-0.5 text-2xl leading-8 font-semibold sm:text-[26px]", cls, flash.cls)}>{price == null ? "—" : fmtBoardPrice(price)}</span>
          {change != null && (
            <span className={cx("flex flex-col text-[13px] leading-[18px]", cls)}>
              <span>{change > 0 ? "+" : ""}{fmtBoardPrice(change)}</span>
              <span>{fmtPct2(pct)}</span>
            </span>
          )}
        </div>
        {/* Màu so với giá tham chiếu: trên xanh, dưới đỏ, bằng vàng */}
        <dl className="m-0 hidden flex-none grid-cols-[auto_auto] gap-x-2 font-mono text-xs leading-[18px] tabular-nums xl:grid">
          <dt className="font-sans text-muted">Cao</dt><dd className={cx("m-0 text-right", vsRef(high))}>{fmtBoardPrice(high)}</dd>
          <dt className="font-sans text-muted">Thấp</dt><dd className={cx("m-0 text-right", vsRef(low))}>{fmtBoardPrice(low)}</dd>
        </dl>
      </div>
      {badge}
      <div data-desk-search="" className="flex-none min-[1360px]:hidden">
        <SymbolSearch compact placeholder="Tìm mã" onSelect={onSelect} className="max-sm:w-28 max-sm:focus-within:w-40" />
      </div>
    </div>
  );
}

/** Khóa cache biểu đồ theo (tài khoản, mã); "" là tập luyện. */
const keyOf = (account: string | null, symbol: string) => `${account ?? ""}|${symbol}`;

export const PaperChartPane = memo(function PaperChartPane({ symbol, account, held, switching, refresh, active, live, draft, quote, marginAllowed, tabs, leading, hiddenOnPhone, onSelect }: {
  symbol: string;
  account: string | null;
  /** Mã đang giữ của tài khoản đang xem, nối bằng dấu phẩy (chuỗi để `memo` so được): tải trước biểu đồ lúc rảnh */
  held: string;
  /** Đang đổi tài khoản: `held` còn là của tài khoản cũ nên chưa tải trước */
  switching: boolean;
  /** Tăng thì tải lại biểu đồ (đặt, hủy lệnh, có lệnh khớp, quay lại tab) */
  refresh: number;
  /** Tab Đặt lệnh đang hiện; ẩn thì tạm dừng hỏi giá */
  active: boolean;
  /** Có luồng bước giá trực tiếp: popup Thông tin hiện thêm ô Khớp, Tổng KL, Tổng GT, nước ngoài */
  live: boolean;
  /** Lệnh đang soạn ở phiếu, để vẽ đường kéo giá */
  draft: DraftStore;
  /** Nơi báo giá trực tiếp đang hiện cho cột mã */
  quote: QuoteStore;
  marginAllowed: boolean;
  /** Hàng chuyển Biểu đồ / Bước giá / Danh mục của điện thoại, ngay dưới đầu khung */
  tabs?: React.ReactNode;
  /** Nút ẩn, hiện cột mã ở thanh công cụ */
  leading?: React.ReactNode;
  hiddenOnPhone: boolean;
  onSelect: (s: string) => void;
}) {
  useEffect(() => { loadPaperChart().catch(() => undefined); }, []);   // cùng lúc với nến, không đợi nến về mới tải
  // Dòng giá trực tiếp (#89), khi tài khoản và máy chủ cho phép; luôn bật, không theo công tắc của biểu đồ Wyckoff
  const realtime = useRealtime(symbol, "1D", { always: true, paused: !active });

  // Biểu đồ theo (tài khoản, mã): cache trong trang, mã đang giữ được tải trước nên bấm dòng Danh mục đổi ngay. Đang tải
  // mã mới thì giữ biểu đồ cũ, làm mờ (không xóa trắng, không nháy); có số liệu mới thì sáng lại.
  const chartKey = keyOf(account, symbol);
  const [attempt, setAttempt] = useState(0);   // tăng khi bấm Thử lại
  const [chartCache] = useState(() => new Map<string, PaperChartData>());
  const chartInflight = useRef(new Map<string, Promise<PaperChartData>>());
  const fetchChart = useCallback((a: string | null, s: string) => {
    const k = keyOf(a, s);
    let p = chartInflight.current.get(k);
    if (!p) {
      p = getPaperChart(s, undefined, a).then((c) => { chartCache.set(k, c); return c; })
        .finally(() => chartInflight.current.delete(k));
      chartInflight.current.set(k, p);
    }
    return p;
  }, [chartCache]);
  const [chartView, setChartView] = useState<{ key: string; chart: PaperChartData | null; error: string | null } | null>(null);
  const [prevChartKey, setPrevChartKey] = useState(chartKey);
  if (chartKey !== prevChartKey) {
    setPrevChartKey(chartKey);
    const hit = chartCache.get(chartKey);
    if (hit) setChartView({ key: chartKey, chart: hit, error: null });
  }
  // Luôn tải lại mã đang xem (cả khi có cache, `refresh` tăng sau đặt lệnh, khớp): cache chỉ để hiện ngay
  useEffect(() => {
    let alive = true;
    const key = keyOf(account, symbol);
    fetchChart(account, symbol).then((c) => { if (alive) setChartView({ key, chart: c, error: null }); }).catch((err: unknown) => {
      if (alive) setChartView({ key, chart: null, error: errMessage(err, "Không tải được biểu đồ.").message });
    });
    return () => { alive = false; };
  }, [symbol, refresh, account, attempt, fetchChart]);
  // Tải trước biểu đồ các mã đang giữ, từng mã một, sau khi biểu đồ đầu đã hiện và trang rảnh
  const firstDone = chartView != null;
  useEffect(() => {
    if (switching || !firstDone || !active || !held) return;
    return idleQueue(held.split(",").map((s) => () => (chartCache.has(keyOf(account, s)) ? undefined : fetchChart(account, s))));
  }, [held, account, switching, firstDone, active, chartCache, fetchChart]);
  const chart = chartView?.chart ?? null;
  const chartLoading = chartView?.key !== chartKey;
  const chartError = chartLoading ? null : chartView?.error ?? null;

  // Đổi mã: nến (có thể có sẵn trong cache) và giá trực tiếp của mã mới về lệch nhau vài trăm ms. Giữ nguyên khung cũ
  // (nến, dòng giá, badge, dòng OHLC; làm mờ) tới khi cả hai đã về, rồi đổi một lần: không có lúc dòng giá, nến đang
  // hình thành biến mất rồi hiện lại.
  const liveBar = realtime.on ? realtime.data : null;
  const ready = !chartLoading && !realtime.pending;
  const [shown, setShown] = useState<{ chart: PaperChartData | null; rt: RealtimeBar | null }>({ chart: null, rt: null });
  if (ready && (shown.chart !== chart || shown.rt !== liveBar)) setShown({ chart, rt: liveBar });
  const pane = ready ? { chart, rt: liveBar } : shown.chart ? shown : { chart, rt: null };
  // Báo cho cột mã đúng số đang hiện ở đầu khung (cả lúc giữ khung cũ khi đổi mã)
  const headQuote = !chartError && realtime.on ? pane.rt?.quote ?? null : null;
  const quoteSymbol = pane.chart?.symbol ?? null;
  useEffect(() => {
    quote.set(headQuote && quoteSymbol ? { symbol: quoteSymbol, price: headQuote.price, pct: headQuote.change_pct, state: quoteState(headQuote) } : null);
  }, [quote, headQuote, quoteSymbol]);
  const headSymbol = chartError ? symbol : pane.chart?.symbol ?? symbol;
  // Số realtime đang hiện là của mã đang chọn mà lần hỏi gần nhất lỗi hoặc quá lâu chưa có số mới
  const rtStale = ready && realtime.stale;
  // Popup Thông tin, phân tích nhanh; đóng thì trả con trỏ về nút đã mở
  const trial = usePaperTrial();
  const sectionRef = useRef<HTMLElement>(null);
  const [quick, setQuick] = useState<QuickPanel | null>(null);
  const quickRef = useRef<QuickPanel | null>(null);
  useEffect(() => { quickRef.current = quick; });
  const closeQuick = useCallback(() => {
    const kind = quickRef.current;
    const inside = document.activeElement?.closest(".quick-pop") != null;
    setQuick(null);
    if (inside) sectionRef.current?.querySelector<HTMLElement>(`[data-quick="${kind}"]`)?.focus({ preventScroll: true });
  }, []);
  return (
    <section ref={sectionRef} aria-labelledby="paper-chart-h" className="flex h-full min-h-0 flex-col">
      {/* Mất kết nối realtime thì giữ giá cuối nhưng làm mờ, badge ghi rõ giờ của số */}
      <ChartHead symbol={headSymbol} chart={pane.chart && !chartError ? pane.chart : null} rt={realtime.on ? pane.rt : null}
        dim={!(ready && !rtStale)} marginAllowed={marginAllowed} onSelect={onSelect}
        badge={realtime.on ? <LiveBadge rt={pane.rt} stale={rtStale} className="max-w-44 min-w-0 max-lg:hidden" /> : null} />
      {tabs}
      {/* Vùng biểu đồ lấp phần còn lại của khung cả lúc đang tải, lỗi. Đang tải mã mới thì giữ nến mã cũ, làm mờ.
          Điện thoại: cao theo màn hình; đang xem Bước giá hoặc Danh mục thì ẩn (vẫn trong cây, không dựng lại) */}
      <div className={cx("relative min-h-0 wide:flex-1 max-wide:h-[max(300px,calc(100dvh_-_384px))]", hiddenOnPhone && "max-wide:hidden")}>
        {pane.chart && !chartError ? (
          <div aria-busy={!ready} className={cx("h-full transition-opacity duration-150", ready ? "opacity-100" : "opacity-50")}>
            <PaperChart data={pane.chart} realtime={pane.rt} draft={draft} leading={leading}
              trailing={<QuickButtons open={quick} onToggle={(k) => setQuick((x) => (x === k ? null : k))} />} />
          </div>
        ) : chartError ? (
          <div className="grid h-full place-items-center p-4"><LoadError message={chartError} onRetry={() => { setChartView(null); setAttempt((x) => x + 1); }} /></div>
        ) : <ChartSkeleton />}
        {quick && active && <QuickAnalysis kind={quick} symbol={symbol} trial={trial} live={live} anchor={sectionRef} onClose={closeQuick} onSwitch={setQuick} />}
        {/* Màn hẹp không đủ chỗ cho badge ở đầu khung: mất kết nối thì báo ngay trên biểu đồ, không đẩy bố cục */}
        {realtime.on && rtStale && !chartError && (
          <div role="status" className="pointer-events-none absolute inset-x-0 bottom-9 flex justify-center lg:hidden"><LiveBadge rt={pane.rt} stale className="bg-raised" /></div>
        )}
      </div>
    </section>
  );
});
