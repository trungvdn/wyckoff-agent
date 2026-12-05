// Vòng Quay Khủng Hoảng (#103, wyckoff/cycle_game.py): kiểu dữ liệu của API, thông tin hiển thị 4 lớp tài sản, nhãn tâm lý.
// Server giữ chuỗi sự kiện và lợi suất, tự tính NAV; giao diện chỉ hiển thị (docs/games.md#vòng-quay-khủng-hoảng).
import { Banknote, Landmark, Rocket, ShieldCheck, type LucideIcon } from "lucide-react";

export type AssetId = "growth" | "defensive" | "haven" | "cash";
export type Weights = Record<AssetId, number>;

export const ASSET_IDS: AssetId[] = ["growth", "defensive", "haven", "cash"];
export const WEIGHT_STEP = 5;
export const NUDGE = 10;
export const EQUAL_WEIGHTS: Weights = { growth: 25, defensive: 25, haven: 25, cash: 25 };

export const ASSET_META: Record<AssetId, { label: string; short: string; note: string; color: string; icon: LucideIcon }> = {
  growth: { label: "Cổ phiếu Tăng trưởng", short: "Tăng trưởng", note: "Biến động mạnh, hưởng lợi khi tiền rẻ", color: "var(--color-fin-cf-investing)", icon: Rocket },
  defensive: { label: "Cổ phiếu Phòng thủ & Cổ tức", short: "Phòng thủ", note: "Biến động thấp, cổ tức +1,5% mỗi quý", color: "var(--color-fin-profit)", icon: ShieldCheck },
  haven: { label: "Vàng & Trái phiếu Chính phủ", short: "Vàng & TPCP", note: "Kênh trú ẩn khi lạm phát, khủng hoảng", color: "var(--color-medal-gold)", icon: Landmark },
  cash: { label: "Tiền mặt (tiết kiệm)", short: "Tiền mặt", note: "Không lỗ, hưởng lãi tiết kiệm của quý", color: "var(--color-fin-revenue)", icon: Banknote },
};

export type CycleNews = {
  quarter: number; id: string; phase: string; phase_label: string; title: string; body: string;
  policy_rate: number; deposit_rate: number; cpi: number; sentiment: number; hint: string;
};

export type CycleQuarter = CycleNews & {
  weights: Weights; returns: Record<AssetId, number>; dividend_pct: number; price_pct: number;
  amounts: Record<AssetId, number>; pnl: Record<AssetId, number>; pnl_total: number;
  nav_before: number; nav: number; quarter_pct: number; advisor: string;
};

export type CycleFinished = {
  title_id: "master" | "manager" | "survivor" | "lesson"; title: string; title_rule: string;
  seeds: number; rewarded: boolean; savings_pct: number; equal_pct: number; nav: number;
};

export type CycleRun = {
  id: string; quarter: number; quarters: number; capital: number; nav: number; return_pct: number; max_dd_pct: number;
  weights: Weights; history: CycleQuarter[];
  series: { nav: number[]; savings: number[]; equal: number[]; nav_pct: number[]; savings_pct: number[]; equal_pct: number[] };
  news: CycleNews | null; finished: CycleFinished | null;
  /** Chỉ có trong kết quả chốt quý: tổng Hạt Mầm sau ván */
  seeds_total?: number;
};

export type CycleHome = {
  seeds: number; rewards_left: number; daily_rewards: number; best_pct: number | null; active: CycleRun | null;
  rules: { capital: number; quarters: number; step: number; dividend_pct: number;
    titles: { id: string; label: string; seeds: number; rule: string }[] };
};

/** Nhãn chỉ số tâm lý 0–100 (khớp `sentiment` của sự kiện). */
export function sentimentLabel(v: number): { label: string; tone: string } {
  if (v < 25) return { label: "Sợ hãi tột độ", tone: "text-neg" };
  if (v < 45) return { label: "Sợ hãi", tone: "text-neg" };
  if (v <= 55) return { label: "Trung lập", tone: "text-ref" };
  if (v <= 75) return { label: "Tham lam", tone: "text-pos" };
  return { label: "Tham lam tột độ", tone: "text-pos" };
}

export const totalOf = (w: Weights) => ASSET_IDS.reduce((a, k) => a + w[k], 0);

/** Đổi một lớp, giữ trong 0..100 và bội số bước. */
export function setWeight(w: Weights, k: AssetId, v: number): Weights {
  const x = Math.max(0, Math.min(100, Math.round(v / WEIGHT_STEP) * WEIGHT_STEP));
  return { ...w, [k]: x };
}

/** Màu chữ theo dấu: dương xanh, âm đỏ, 0 vàng tham chiếu (money.md). */
export const toneOf = (x: number) => (x > 0 ? "text-pos" : x < 0 ? "text-neg" : "text-ref");
