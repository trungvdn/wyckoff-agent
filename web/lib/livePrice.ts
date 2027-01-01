// Giá trong phiên của một dòng mã: Watchlist trang Phương pháp Wyckoff (docs/watchlist.md#giá-trong-phiên) và cột mã trang Đặt lệnh
// (docs/paper-trading.md#bố-cục-trang-đặt-lệnh)
import type { BreadthState, MarketLiveStocks, PaperBoardRow, PaperPriceState, RealtimeBar } from "./types";

/** Giá trực tiếp mà thanh mã đang dùng: `session` đang trong giờ và nút Trực tiếp bật; `bar` là của `symbol` */
export interface LiveSource { session: boolean; symbol: string | null; bar: RealtimeBar | null }
export type LivePrice = { price: number; pct: number; state: PaperPriceState | BreadthState | null };

/** Mã đang xem dùng đúng số của thanh mã; mã khác lấy giá trong phiên chung. null: hiện giá đóng cửa của dòng. */
export function livePrice(r: { symbol: string; as_of?: string | null }, live: LiveSource, board: MarketLiveStocks | null): LivePrice | null {
  if (!live.session) return null;
  if (live.bar && r.symbol === live.symbol) {
    const q = live.bar.status === "live" ? live.bar.quote : null;
    return q && q.change_pct != null ? { price: q.price, pct: q.change_pct, state: quoteState(q) } : null;
  }
  const x = board?.stocks[r.symbol];
  // Dòng đã có số của chính phiên này (vừa đồng bộ) thì số đã chốt đúng hơn
  return x && board.session_day && (!r.as_of || r.as_of < board.session_day) ? { price: x[0], pct: x[1], state: x[2] } : null;
}

/** Giá đang hiện ở đầu biểu đồ trang Đặt lệnh (luồng trực tiếp) */
export interface ShownQuote { symbol: string; price: number; pct: number | null; state: PaperPriceState | null }

/** Trạng thái giá theo tham chiếu, trần, sàn của phiên */
export function quoteState(q: { price: number; ref: number | null; ceiling: number | null; floor: number | null }): PaperPriceState | null {
  const same = (x: number | null) => x != null && Math.abs(q.price - x) < 1e-9;
  if (q.ref == null) return null;
  if (same(q.ceiling)) return "ceiling";
  if (same(q.floor)) return "floor";
  return same(q.ref) ? "ref" : q.price > q.ref ? "up" : "down";
}

/** Dòng của cột mã trang Đặt lệnh theo giá mới nhất: mã đang xem cùng số với đầu biểu đồ, mã khác lấy giá trong phiên chung;
 *  thiếu cả hai thì giữ số của Bảng giá. `feed` null khi chưa có hoặc đang mất kết nối. */
export function liveBoardRow<T extends Pick<PaperBoardRow, "symbol" | "session" | "live" | "price" | "change_pct" | "price_state">>(
  r: T, chart: ShownQuote | null, feed: MarketLiveStocks | null): T {
  if (chart && chart.symbol === r.symbol && chart.pct != null) return { ...r, price: chart.price, change_pct: chart.pct, price_state: chart.state };
  const x = feed?.stocks[r.symbol];
  if (!x || !feed.session_day || feed.session_day < r.session) return r;
  // Mã chưa khớp lệnh nào hôm nay: nguồn chung trả giá tham chiếu, Bảng giá để trống. Giữ trống
  if (r.live && r.price == null && x[1] === 0) return r;
  return { ...r, price: x[0], change_pct: x[1], price_state: x[2] === "unchanged" ? "ref" : x[2] };
}
