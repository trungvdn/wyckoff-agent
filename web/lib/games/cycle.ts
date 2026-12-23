// Vòng Quay Khủng Hoảng (#103, wyckoff/cycle_game.py): kiểu dữ liệu của API, thông tin hiển thị 4 lớp tài sản và 5 pha.
// Server giữ chuỗi sự kiện, cú sốc và lợi suất, tự tính NAV; giao diện chỉ hiển thị (docs/games.md#vòng-quay-khủng-hoảng).
import { Anchor, Banknote, CloudLightning, Flame, Landmark, ShieldCheck, Sprout, Sun, TrendingUp, type LucideIcon } from "lucide-react";

export type AssetId = "growth" | "defensive" | "haven" | "cash";
export type Weights = Record<AssetId, number>;
export type PhaseId = "recovery" | "boom" | "inflation" | "crisis" | "bottom";
export type ShockChoice = "cut" | "hold" | "buy";

export const ASSET_IDS: AssetId[] = ["growth", "defensive", "haven", "cash"];
/** Mỗi lần bấm + hoặc − trên cột vốn (điểm %) */
export const NUDGE = 10;
export const EQUAL_WEIGHTS: Weights = { growth: 25, defensive: 25, haven: 25, cash: 25 };

export const ASSET_META: Record<AssetId, { short: string; note: string; color: string; icon: LucideIcon }> = {
  growth: { short: "Tăng trưởng", note: "Lên mạnh, xuống cũng mạnh", color: "var(--color-fin-cf-investing)", icon: TrendingUp },
  defensive: { short: "Phòng thủ", note: "Ít biến động, có cổ tức", color: "var(--color-fin-profit)", icon: ShieldCheck },
  haven: { short: "Vàng", note: "Vàng và trái phiếu Chính phủ", color: "var(--color-medal-gold)", icon: Landmark },
  cash: { short: "Tiền mặt", note: "Không lỗ, hưởng lãi tiết kiệm", color: "var(--color-fin-revenue)", icon: Banknote },
};

/** 5 pha theo chiều kim đồng hồ trên vòng quay. */
export const PHASES: { id: PhaseId; label: string; color: string; icon: LucideIcon }[] = [
  { id: "recovery", label: "Phục hồi", color: "var(--color-pos)", icon: Sprout },
  { id: "boom", label: "Bùng nổ", color: "var(--color-medal-gold)", icon: Sun },
  { id: "inflation", label: "Lạm phát", color: "var(--color-game-signal)", icon: Flame },
  { id: "crisis", label: "Khủng hoảng", color: "var(--color-neg)", icon: CloudLightning },
  { id: "bottom", label: "Tạo đáy", color: "var(--color-game-accent)", icon: Anchor },
];
export const phaseOf = (id: PhaseId) => PHASES.find((p) => p.id === id) ?? PHASES[0];

/** Bản tin trước khi chốt: ba mức 1–3 và một manh mối; không có pha hay lợi suất. */
export type CycleNews = { quarter: number; title: string; rate: number; price: number; mood: number; tip: string };

export type CycleQuarter = {
  quarter: number; title: string; phase: PhaseId; phase_label: string; note: string; reversed: boolean;
  shock: { title: string; real: boolean; choice: ShockChoice; growth_pct: number } | null;
  guess: PhaseId | null; guess_ok: boolean | null;
  weights: Weights; returns: Record<AssetId, number>; amounts: Record<AssetId, number>; pnl: Record<AssetId, number>;
  fee: number; pnl_total: number; nav_before: number; nav: number;
  quarter_pct: number; equal_pct: number; edge_pct: number;
};

export type CycleFinished = {
  title_id: "master" | "manager" | "survivor" | "lesson"; title: string; title_rule: string;
  seeds: number; rewarded: boolean; equal_pct: number; edge_pct: number; nav: number; guessed: number;
};

export type CycleShock = { title: string; guess: PhaseId | null; seconds: number; /** Giây còn lại theo giờ server */ left: number };

export type CycleRun = {
  id: string; quarter: number; quarters: number; capital: number; nav: number; return_pct: number; max_dd_pct: number;
  weights: Weights; history: CycleQuarter[];
  series: { nav_pct: number[]; equal_pct: number[] };
  news: CycleNews | null; shock: CycleShock | null; finished: CycleFinished | null;
  /** Chỉ có trong kết quả chốt quý: tổng Hạt Mầm sau ván */
  seeds_total?: number;
  /** Giọt Sương nhận ở ván vừa kết thúc (Thử thách Thực chiến) và lý do không nhận, nếu có */
  dew?: number; dew_note?: string | null;
};

export type CycleHome = {
  seeds: number; rewards_left: number; daily_rewards: number; best_pct: number | null; active: CycleRun | null;
  rules: { capital: number; quarters: number; step: number; fee_pct: number;
    titles: { id: string; label: string; seeds: number; rule: string }[] };
};

/** Tỷ trọng mẫu ở bàn chia vốn (bội số của 5, tổng 100). */
export const PRESETS: { id: string; label: string; weights: Weights }[] = [
  { id: "defense", label: "Phòng thủ", weights: { growth: 10, defensive: 30, haven: 30, cash: 30 } },
  { id: "equal", label: "Chia đều", weights: EQUAL_WEIGHTS },
  { id: "attack", label: "Tấn công", weights: { growth: 50, defensive: 20, haven: 10, cash: 20 } },
];
export const sameWeights = (a: Weights, b: Weights) => ASSET_IDS.every((k) => a[k] === b[k]);

/** Thêm hoặc bớt vốn ở một lớp; Tiền mặt là phần còn lại nên tổng luôn đúng 100%. */
export function shiftWeight(w: Weights, k: Exclude<AssetId, "cash">, delta: number): Weights {
  const d = Math.max(-w[k], Math.min(w.cash, delta));
  return { ...w, [k]: w[k] + d, cash: w.cash - d };
}

/** Màu chữ theo dấu: dương xanh, âm đỏ, 0 vàng tham chiếu (money.md). */
export const toneOf = (x: number) => (x > 0 ? "text-pos" : x < 0 ? "text-neg" : "text-ref");
