"use client";

// Nguồn số liệu của trang VN-Index phía trình duyệt. Mỗi nguồn có trạng thái riêng để lỗi một nguồn không làm
// hỏng cả trang:
// - Trong phiên: `/api/market/indices-intraday` (gọi chung với thanh chỉ số trên cùng, lib/marketIntradayCache.ts) và
//   `/api/market/indices-daily` (nến hôm nay gộp từ nến phút: mở cửa, cao, thấp). Tự làm mới 30 giây một lần trong giờ
//   giao dịch khi tab đang hiện.
// - Phân tích cuối ngày: `/api/market` (server dựng sẵn khi tải trang, chỉ tải lại khi bấm Làm mới).
// - Toàn thị trường: `/api/market/breadth` (phiên đã đóng trong cache/), tải một lần, tải lại khi bấm Làm mới.
// - Phía sau chỉ số: `/api/market/structure` (trung vị, phân bố, ngành, đợt giảm; phiên đã đóng), cùng nhịp với breadth.
// - Khối ngoại: `/api/market/foreign` (phiên đã tải đủ, có sau 16:30), cùng nhịp với breadth.
// - Phiên hiện tại: `/api/market/session` (khối lượng lũy kế so cùng giờ, nhận định trong phiên), làm mới cùng nhịp 30 giây.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getMarket, getMarketBreadth, getMarketForeign, getMarketIndexDaily, getMarketSession, getMarketStructure } from "@/lib/api";
import { fetchMarketIndices, memoryMarketIndices, subscribeMarketIndices } from "@/lib/marketIntradayCache";
import type { MarketBreadth, MarketForeign, MarketIndexDaily, MarketIndices, MarketOverview, MarketSession, MarketStructure } from "@/lib/types";

export const LIVE_REFRESH_MS = 30_000;

export type Load<T> = { data: T | null; error: string | null; loading: boolean };

const noopSubscribe = () => () => {};

const message = (err: unknown) => (err instanceof Error && err.message ? err.message : "Không tải được dữ liệu.");

export function useMarketData(initial: MarketOverview) {
  const [overview, setOverview] = useState<Load<MarketOverview>>({ data: initial, error: null, loading: false });
  const [live, setLive] = useState<Load<MarketIndices>>(() => ({ data: memoryMarketIndices(), error: null, loading: true }));
  const [daily, setDaily] = useState<Load<MarketIndexDaily>>({ data: null, error: null, loading: true });
  const [breadth, setBreadth] = useState<Load<MarketBreadth>>({ data: null, error: null, loading: true });
  const [structure, setStructure] = useState<Load<MarketStructure>>({ data: null, error: null, loading: true });
  const [foreign, setForeign] = useState<Load<MarketForeign>>({ data: null, error: null, loading: true });
  const [session, setSession] = useState<Load<MarketSession>>({ data: null, error: null, loading: true });
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const alive = useRef(true);
  // Bật lại khi effect chạy lại (StrictMode, tab keep-alive ẩn rồi hiện), tắt khi dọn
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  // Dữ liệu ban đầu đổi (điều hướng lại trang) thì nhận bản mới
  const [prevInitial, setPrevInitial] = useState(initial);
  if (prevInitial !== initial) {
    setPrevInitial(initial);
    setOverview({ data: initial, error: null, loading: false });
  }

  useEffect(() => subscribeMarketIndices((d) => {
    if (!alive.current) return;
    setLive({ data: d, error: null, loading: false });
    setUpdatedAt(new Date());
  }), []);

  const loadLive = useCallback(() =>
    fetchMarketIndices().catch((err: unknown) => {
      if (alive.current) setLive((s) => ({ data: s.data, error: message(err), loading: false }));
    }), []);
  const loadDaily = useCallback(() =>
    getMarketIndexDaily().then(
      (d) => { if (alive.current) setDaily({ data: d, error: null, loading: false }); },
      (err: unknown) => { if (alive.current) setDaily((s) => ({ data: s.data, error: message(err), loading: false })); },
    ), []);
  const loadBreadth = useCallback(() =>
    getMarketBreadth().then(
      (d) => { if (alive.current) setBreadth({ data: d, error: null, loading: false }); },
      (err: unknown) => { if (alive.current) setBreadth((s) => ({ data: s.data, error: message(err), loading: false })); },
    ), []);

  const loadStructure = useCallback(() =>
    getMarketStructure().then(
      (d) => { if (alive.current) setStructure({ data: d, error: null, loading: false }); },
      (err: unknown) => { if (alive.current) setStructure((s) => ({ data: s.data, error: message(err), loading: false })); },
    ), []);

  const loadForeign = useCallback(() =>
    getMarketForeign().then(
      (d) => { if (alive.current) setForeign({ data: d, error: null, loading: false }); },
      (err: unknown) => { if (alive.current) setForeign((s) => ({ data: s.data, error: message(err), loading: false })); },
    ), []);

  const loadSession = useCallback(() =>
    getMarketSession().then(
      (d) => { if (alive.current) setSession({ data: d, error: null, loading: false }); },
      (err: unknown) => { if (alive.current) setSession((s) => ({ data: s.data, error: message(err), loading: false })); },
    ), []);

  useEffect(() => {
    void loadLive();
    void loadDaily();
    void loadBreadth();
    void loadStructure();
    void loadForeign();
    void loadSession();
  }, [loadLive, loadDaily, loadBreadth, loadStructure, loadForeign, loadSession]);

  // Trong phiên: tự làm mới số trong phiên (tab ẩn thì bỏ lượt)
  const inSession = live.data?.session_status === "live";
  useEffect(() => {
    if (!inSession) return;
    const id = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void loadLive();
      void loadDaily();
      void loadSession();
    }, LIVE_REFRESH_MS);
    return () => window.clearInterval(id);
  }, [inSession, loadLive, loadDaily, loadSession]);

  /** Bấm Làm mới: tải lại mọi nguồn, giữ số cũ trên màn hình trong lúc chờ. */
  const refresh = useCallback(async () => {
    setRefreshing(true);
    const o = getMarket().then(
      (d) => { if (alive.current) setOverview({ data: d, error: null, loading: false }); },
      (err: unknown) => { if (alive.current) setOverview((s) => ({ ...s, error: message(err) })); },
    );
    await Promise.allSettled([o, loadLive(), loadDaily(), loadBreadth(), loadStructure(), loadForeign(), loadSession()]);
    if (alive.current) setRefreshing(false);
  }, [loadLive, loadDaily, loadBreadth, loadStructure, loadForeign, loadSession]);

  // Số trong phiên giữ trong bộ nhớ trình duyệt (thanh chỉ số đã tải) và trạng thái phiên tính theo giờ hiện tại: chỉ dùng
  // sau khi hydrate để HTML của server và lần vẽ đầu ở trình duyệt giống nhau.
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const shownLive: Load<MarketIndices> = hydrated ? live : { data: null, error: null, loading: true };

  return { overview, live: shownLive, daily, breadth, structure, foreign, session, updatedAt, refresh, refreshing };
}
