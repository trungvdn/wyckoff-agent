"use client";

// Giá trong phiên của mọi mã HOSE cho mốc 1 phiên (`/api/realtime/market/stocks`): hỏi 5 giây một lần khi phần Cổ phiếu đang
// nằm trong màn hình và tab đang mở. Tài khoản không có quyền realtime, máy chủ chưa bật: dừng hỏi, giữ số phiên đã đóng.
// Cột trái trang Phương pháp Wyckoff cũng dùng, gửi kèm id danh sách đang mở (`list`) để server hỏi dày các mã đó.
// Ngoài phiên: hỏi lại sau 2 phút để tự chuyển khi thị trường mở cửa.
import { useEffect, useState } from "react";
import { ApiError, getMarketLiveStocks } from "@/lib/api";
import type { MarketLiveStocks } from "@/lib/types";

const EVERY_MS = 5_000;
const IDLE_MS = 120_000;
const RETRY_MS = 15_000;

/** `moved`: mã vừa đổi giá so với lần trước (1 lên, -1 xuống); `round` đổi mỗi lần nhận số mới. */
export type LiveStocks = { data: MarketLiveStocks | null; moved: Record<string, 1 | -1>; round: number; stale: boolean };

export function useLiveStocks(active: boolean, list?: string): LiveStocks {
  const [state, setState] = useState<LiveStocks>({ data: null, moved: {}, round: 0, stale: false });
  useEffect(() => {
    if (!active) return;
    const ac = new AbortController();
    let timer = 0;
    const next = (ms: number) => { timer = window.setTimeout(load, ms); };
    async function load() {
      if (document.visibilityState !== "visible") { next(EVERY_MS); return; }
      try {
        const d = await getMarketLiveStocks(ac.signal, list);
        setState((s) => {
          const moved: LiveStocks["moved"] = {};
          if (s.data?.session_day === d.session_day) {
            for (const [k, v] of Object.entries(d.stocks)) {
              const old = s.data?.stocks[k];
              if (old && old[0] !== v[0]) moved[k] = v[0] > old[0] ? 1 : -1;
            }
          }
          return { data: d, moved, round: s.round + 1, stale: false };
        });
        next(d.status === "loading" ? 2_000 : d.status === "off" || d.status === "closed" ? IDLE_MS : EVERY_MS);
      } catch (err) {
        if (ac.signal.aborted) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) return;
        setState((s) => ({ ...s, moved: {}, stale: true }));
        next(RETRY_MS);
      }
    }
    void load();
    return () => { ac.abort(); window.clearTimeout(timer); };
  }, [active, list]);
  return state;
}
