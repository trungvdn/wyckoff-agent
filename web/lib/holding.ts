// Thử nắm giữ (docs/holding-test.md): kiểu dữ liệu của `/api/stocks/{mã}/holding` (wyckoff/holding_test.py) và phần nhân tỷ lệ
// với số tiền đang nhập. Số tiền chỉ ở trình duyệt, không gửi lên máy chủ. File này không import "@/..." để `node --test` chạy được.

export interface HoldingStats { entries: number; win_pct: number; p10: number; median: number; p90: number; low_median: number; beat_pct: number | null }
export interface HoldingHorizon { sessions: number; label: string; /** null: chưa đủ ngày mua để tính */ stats: HoldingStats | null }
export interface HoldingTolerance { loss: number; hit_pct: number; hits: number; recovered_pct: number | null; deeper_pct: number | null }
export interface HoldingCost { fee_pct: number; sell_tax_pct: number }

export interface HoldingData {
  /** Mọi phiên có giá; `ret`, `low`, `low_at`, `vs` có một phần tử cho mỗi ngày mua, tính từ `days[0]` */
  days: string[]; close: number[]; index: number[] | null;
  ret: number[]; low: number[]; low_at: number[]; vs: number[] | null;
  picks: { worst: number; middle: number; best: number };
  windows: number;
  /** [phiên thứ t, mốc 10%, mốc 90%] */
  band: [number, number, number][];
  tolerance: HoldingTolerance[];
  exit: {
    traded_vnd: number; liquidity_pct: number; per_session_vnd: number;
    limit: { pct: number; sessions: number; day: string | null; change_pct: number | null };
    settle: { sessions: number; day: string; change_pct: number };
  };
}

export interface HoldingView {
  symbol: string; name: string | null; exchange: string | null; sessions: number; label: string; as_of: string | null; history: number;
  cost: HoldingCost; horizons: HoldingHorizon[]; available: boolean; data: HoldingData | null;
}

export const MIN_MONEY = 1_000_000;
export const MAX_MONEY = 100_000_000_000;

/** "50.000.000" -> 50000000; ngoài khoảng cho phép hoặc trống -> null */
export function parseMoney(text: string): number | null {
  const v = Number(text.replace(/\D/g, ""));
  return v >= MIN_MONEY && v <= MAX_MONEY ? v : null;
}

/** % của số tiền, tròn đồng: (50000000, -19.36) -> -9680000 */
export const amountOf = (money: number, pct: number) => Math.round((money * pct) / 100);

/** Số tiền trong câu kết luận, giữ hai chữ số có nghĩa: 5490000 -> 5500000 */
export function roundMoney(vnd: number): number {
  if (!vnd) return 0;
  const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.abs(vnd))) - 1);
  return Math.round(vnd / step) * step;
}

/** Lãi lỗ % sau phí và thuế nếu bán ở từng phiên, từ ngày mua `at` tới `at + n`; cùng công thức `_net` của máy chủ (chỉ để vẽ đường) */
export function pathOf(prices: number[], at: number, n: number, cost: HoldingCost): number[] {
  const k = (100 - cost.fee_pct - cost.sell_tax_pct) / (100 + cost.fee_pct);
  return prices.slice(at, at + n + 1).map((p) => ((p / prices[at]) * k - 1) * 100);
}

/** Phiên đầu tiên lỗ tới `loss`%; không chạm -> null */
export function crossAt(path: number[], loss: number): number | null {
  const i = path.findIndex((v) => v <= -loss);
  return i < 0 ? null : i;
}

/** Số phiên để bán hết khi chỉ chiếm phần thanh khoản cho phép; không có khớp lệnh -> null */
export const sessionsToSell = (money: number, perSession: number) => (perSession > 0 ? Math.max(1, Math.ceil(money / perSession)) : null);

/** Vạch chia tròn 1, 2, 2,5, 5 x 10^k trong [lo, hi], khoảng `count` vạch */
export function ticks(lo: number, hi: number, count: number): number[] {
  const raw = (hi - lo) / count, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw) ?? raw;
  const from = Math.ceil(lo / step - 1e-9), to = Math.floor(hi / step + 1e-9);
  return Array.from({ length: to - from + 1 }, (_, i) => (from + i) * step + 0);
}
