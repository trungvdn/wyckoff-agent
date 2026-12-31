// Giá của một dòng Watchlist ở trang Phương pháp Wyckoff trong phiên (docs/watchlist.md#giá-trong-phiên)
import type { MarketLiveStocks, RealtimeBar } from "./types";

/** Giá trực tiếp mà thanh mã đang dùng: `session` đang trong giờ và nút Trực tiếp bật; `bar` là của `symbol` */
export interface LiveSource { session: boolean; symbol: string | null; bar: RealtimeBar | null }
export type LivePrice = { price: number; pct: number };

/** Mã đang xem dùng đúng số của thanh mã; mã khác lấy giá trong phiên chung. null: hiện giá đóng cửa của dòng. */
export function livePrice(r: { symbol: string; as_of?: string | null }, live: LiveSource, board: MarketLiveStocks | null): LivePrice | null {
  if (!live.session) return null;
  if (live.bar && r.symbol === live.symbol) {
    const q = live.bar.status === "live" ? live.bar.quote : null;
    return q && q.change_pct != null ? { price: q.price, pct: q.change_pct } : null;
  }
  const x = board?.stocks[r.symbol];
  // Dòng đã có số của chính phiên này (vừa đồng bộ) thì số đã chốt đúng hơn
  return x && board.session_day && (!r.as_of || r.as_of < board.session_day) ? { price: x[0], pct: x[1] } : null;
}
