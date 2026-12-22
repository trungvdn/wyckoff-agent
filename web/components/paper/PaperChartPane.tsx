"use client";

// Khung biểu đồ của tab Đặt lệnh: ô tìm mã, giá, badge Trực tiếp và biểu đồ. Tự hỏi giá trực tiếp và giữ cache biểu đồ, tách
// khỏi PaperOverviewView nên mỗi lần giá đổi (3 giây) chỉ khung này vẽ lại, không kéo theo Danh mục, lệnh và form Đặt lệnh.
// Thư viện biểu đồ (lightweight-charts) nằm ở gói JS riêng, tải song song với nến; form hiện trước, không chờ gói này.
import dynamic from "next/dynamic";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { LiveBadge } from "@/components/dashboard/LiveQuote";
import { errMessage } from "@/components/portfolio/orderFormBits";
import { SymbolSearch, loadSymbols } from "@/components/search/SymbolSearch";
import { Card, cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { getPaperChart } from "@/lib/api";
import { fmtBoardPrice, fmtPct2 } from "@/lib/format";
import type { PaperChartData, RealtimeBar, SymbolItem } from "@/lib/types";
import { useFlash } from "@/lib/useFlash";
import { useRealtime } from "@/lib/useRealtime";
import { idleQueue } from "@/lib/whenIdle";

/** Giữ chỗ đúng ba hàng của PaperChart (OHLC 32px, khung nến 352 / 412px, chân 24px) nên biểu đồ hiện ra không đẩy trang. */
function ChartSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-2">
      <span className="sr-only">Đang tải biểu đồ…</span>
      <div className="flex h-8 items-center justify-between gap-3"><Skeleton className="h-3.5 w-1/2" /><Skeleton className="h-8 w-44" /></div>
      <Skeleton className="h-[352px] rounded-lg sm:h-[412px]" />
      <div className="flex h-6 items-center"><Skeleton className="h-3 w-1/3" /></div>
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

/** Header biểu đồ kiểu thanh mã của TradingView / IBKR: hàng trên là mã đậm kèm tên công ty, hàng dưới là giá lớn và
 *  thay đổi (số, %), bên phải là Cao, Thấp trong phiên. Có giá trực tiếp thì lấy theo giá khớp, không thì theo nến cuối.
 *  Khung từ 720px xếp một hàng cao 64px; hẹp hơn thì hai hàng cao 104px (ô tìm mã và badge ở trên, giá ở dưới) để giá không
 *  đè lên Cao, Thấp hay badge. Mỗi cỡ một chiều cao cố định nên đổi mã, tải giá không làm nhảy bố cục. */
function ChartHead({ symbol, chart, rt, dim, onSelect, badge }: {
  symbol: string; chart: PaperChartData | null; rt: RealtimeBar | null; dim: boolean; onSelect: (s: string) => void; badge: React.ReactNode;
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
  const cls = change == null ? "text-fg" : Math.abs(change) < 1e-9 ? "text-ref" : change > 0 ? "text-pos" : "text-neg";
  const flash = useFlash(price);
  // Giá tham chiếu của phiên đang hiện: luồng trực tiếp, không có thì giá đóng cửa phiên trước nến cuối (không dùng
  // tham chiếu của phiên kế tiếp trong `chart.quote`, đó là giá đóng cửa của chính nến cuối)
  const ref = q?.ref ?? prev;
  const vsRef = (x: number | null) => (x == null || ref == null ? "text-fg" : Math.abs(x - ref) < 1e-9 ? "text-ref" : x > ref ? "text-pos" : "text-neg");
  return (
    // z-10: ô gợi ý mã xổ xuống nằm trên biểu đồ (@container tạo lớp xếp riêng)
    <div className="@container relative z-10">
      <div className="grid h-[104px] grid-cols-[minmax(7rem,1fr)_minmax(0,auto)] content-between items-center gap-x-4 @[720px]:flex @[720px]:h-16 @[720px]:justify-between">
        <SymbolSearch compact placeholder="Tìm mã..." onSelect={onSelect} className="min-w-0 max-w-full @[720px]:shrink-0" />
        <div className={cx("order-last col-span-2 flex min-w-0 items-center gap-x-8 transition-opacity duration-150 @[720px]:order-none @[720px]:flex-1", dim && "opacity-50")} aria-label={`Giá ${symbol}`} role="group">
          <div className="flex min-w-0 flex-col justify-center">
            <h3 id="paper-chart-h" className="m-0 flex min-w-0 items-baseline gap-2 whitespace-nowrap">
              <span className="text-[17px] leading-6 font-bold text-fg">{symbol}</span>
              <span className="min-w-0 truncate text-[13px] text-muted">{name ?? ""}</span>
            </h3>
            <div className="flex min-w-0 items-baseline gap-x-3 font-mono whitespace-nowrap tabular-nums">
              <span key={flash.key} className={cx("rounded px-0.5 text-[26px] leading-8 font-semibold", cls, flash.cls)}>{price == null ? "—" : fmtBoardPrice(price)}</span>
              {change != null && (
                <span className={cx("text-[13px]", cls)}>{change > 0 ? "+" : ""}{fmtBoardPrice(change)} ({fmtPct2(pct)})</span>
              )}
            </div>
          </div>
          {/* Cao, Thấp ngay cạnh khối mã: màu so với giá tham chiếu (trên xanh, dưới đỏ, bằng vàng) */}
          <dl className="m-0 grid shrink-0 grid-cols-[auto_auto] items-baseline gap-x-3 gap-y-0.5 font-mono text-[13px] tabular-nums @max-[420px]:hidden">
            <dt className="font-sans text-muted">Cao</dt><dd className={cx("m-0 text-right", vsRef(high))}>{high == null ? "—" : fmtBoardPrice(high)}</dd>
            <dt className="font-sans text-muted">Thấp</dt><dd className={cx("m-0 text-right", vsRef(low))}>{low == null ? "—" : fmtBoardPrice(low)}</dd>
          </dl>
        </div>
        {badge}
      </div>
    </div>
  );
}

/** Khóa cache biểu đồ theo (tài khoản, mã); "" là tập luyện. */
const keyOf = (account: string | null, symbol: string) => `${account ?? ""}|${symbol}`;

export const PaperChartPane = memo(function PaperChartPane({ symbol, account, held, switching, refresh, active, onSelect }: {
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
  onSelect: (s: string) => void;
}) {
  useEffect(() => { loadPaperChart().catch(() => undefined); }, []);   // cùng lúc với nến, không đợi nến về mới tải
  // Dòng giá trực tiếp (#89), khi tài khoản và máy chủ cho phép; luôn bật, không theo công tắc của biểu đồ Wyckoff
  const realtime = useRealtime(symbol, "1D", { always: true, paused: !active });

  // Biểu đồ theo (tài khoản, mã): cache trong trang, mã đang giữ được tải trước nên bấm dòng Danh mục đổi ngay. Đang tải
  // mã mới thì giữ biểu đồ cũ, làm mờ (không xóa trắng, không nháy); có số liệu mới thì sáng lại.
  const chartKey = keyOf(account, symbol);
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
  }, [symbol, refresh, account, fetchChart]);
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
  const headSymbol = chartError ? symbol : pane.chart?.symbol ?? symbol;
  // Số realtime đang hiện là của mã đang chọn mà lần hỏi gần nhất lỗi hoặc quá lâu chưa có số mới
  const rtStale = ready && realtime.stale;
  return (
    <Card labelledBy="paper-chart-h" className="gap-2">
      {/* Header biểu đồ: ô tìm mã, mã + tên công ty, giá và thay đổi, Cao / Thấp. Mất kết nối realtime thì giữ giá cuối
          nhưng làm mờ, badge bên phải ghi rõ giờ của số. Hàng 2 (dòng OHLC, khung thời gian) ở PaperChart. */}
      <ChartHead symbol={headSymbol} chart={pane.chart && !chartError ? pane.chart : null} rt={realtime.on ? pane.rt : null}
        dim={!(ready && !rtStale)} onSelect={onSelect}
        badge={realtime.on ? <LiveBadge rt={pane.rt} stale={rtStale} className="max-w-56 min-w-0 @[720px]:shrink-0" /> : null} />
      {/* Vùng biểu đồ cao cố định (hàng OHLC và khung thời gian 32px + khung nến 412px + chân 24px, khoảng cách 8px) cả
          lúc đang tải, lỗi: đổi mã không làm trang co lại rồi giãn ra. Màn hình hẹp khung nến 352px. Đang tải mã mới thì
          giữ nến mã cũ, làm mờ. */}
      <div className="h-[424px] sm:h-[484px]">
        {pane.chart && !chartError ? (
          <div aria-busy={!ready} className={cx("transition-opacity duration-150", ready ? "opacity-100" : "opacity-50")}>
            <PaperChart data={pane.chart} realtime={pane.rt} />
          </div>
        ) : chartError ? <p role="alert" className="m-0 text-sm text-muted">{chartError}</p> : <ChartSkeleton />}
      </div>
    </Card>
  );
});
