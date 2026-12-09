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
  /** Giọt Sương nhận ở ván vừa kết thúc (Thử thách Thực chiến) và lý do không nhận, nếu có */
  dew?: number; dew_note?: string | null;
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

/** Preset tỷ trọng ở bàn phân bổ (bội số của WEIGHT_STEP, tổng 100). */
export const PRESETS: { id: string; label: string; weights: Weights }[] = [
  { id: "equal", label: "Chia đều 25%", weights: EQUAL_WEIGHTS },
  { id: "defense", label: "Phòng thủ", weights: { growth: 10, defensive: 35, haven: 30, cash: 25 } },
  { id: "attack", label: "Tấn công", weights: { growth: 55, defensive: 20, haven: 15, cash: 10 } },
];

/**
 * Chia `units` bước (WEIGHT_STEP) cho các lớp trong `ids` theo tỷ lệ tỷ trọng hiện có (phương pháp phần dư lớn nhất), nên
 * tổng luôn đúng, không dồn sai số làm tròn. Tất cả bằng 0 thì chia đều.
 */
function share(w: Weights, ids: AssetId[], units: number): Weights {
  const out = { ...w };
  if (!ids.length) return out;
  const base = ids.reduce((a, k) => a + w[k], 0);
  const raw = ids.map((k) => (base > 0 ? (w[k] / base) * units : units / ids.length));
  const floors = raw.map(Math.floor);
  let left = units - floors.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - floors[i], i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of order) {
    if (left <= 0) break;
    floors[i] += 1;
    left -= 1;
  }
  ids.forEach((k, i) => { out[k] = floors[i] * WEIGHT_STEP; });
  return out;
}

const lockedSum = (w: Weights, locked: ReadonlySet<AssetId>) => ASSET_IDS.reduce((a, k) => a + (locked.has(k) ? w[k] : 0), 0);

/** Kéo một lớp: không khóa lớp nào thì chỉ đổi lớp đó; có lớp khóa thì phần thừa/thiếu dồn sang các lớp chưa khóa còn lại. */
export function setWeightLocked(w: Weights, k: AssetId, v: number, locked: ReadonlySet<AssetId>): Weights {
  if (locked.size === 0) return setWeight(w, k, v);
  const others = ASSET_IDS.filter((x) => x !== k && !locked.has(x));
  const room = 100 - lockedSum(w, locked);
  const x = others.length ? setWeight(w, k, Math.min(v, room))[k] : room;
  return share({ ...w, [k]: x }, others, (100 - lockedSum(w, locked) - x) / WEIGHT_STEP);
}

/** Tự cân bằng về đúng 100%: chia phần còn lại sau các lớp khóa cho các lớp chưa khóa (không đổi gì nếu mọi lớp đều khóa). */
export function autoBalance(w: Weights, locked: ReadonlySet<AssetId>): Weights {
  const free = ASSET_IDS.filter((k) => !locked.has(k));
  if (!free.length) return w;
  return share(w, free, (100 - lockedSum(w, locked)) / WEIGHT_STEP);
}

/** Màu ngữ nghĩa của pha chu kỳ trên bản tin: xanh tăng trưởng, hổ phách lạm phát, đỏ khủng hoảng. */
export const PHASE_TONE: Record<string, { text: string; chip: string; bar: string }> = {
  recovery: { text: "text-pos", chip: "border-pos/40 bg-pos/10 text-pos", bar: "bg-pos" },
  boom: { text: "text-pos", chip: "border-pos/40 bg-pos/10 text-pos", bar: "bg-pos" },
  bottom: { text: "text-game-accent", chip: "border-game-accent/40 bg-game-accent/10 text-game-accent", bar: "bg-game-accent" },
  inflation: { text: "text-notice-warn", chip: "border-notice-warn/40 bg-notice-warn/10 text-notice-warn", bar: "bg-notice-warn" },
  crisis: { text: "text-neg", chip: "border-neg/40 bg-neg/10 text-neg", bar: "bg-neg" },
};
export const phaseTone = (phase: string) => PHASE_TONE[phase] ?? PHASE_TONE.recovery;

/** Lợi suất quý của danh mục Chia đều 25% (điểm %), từ chuỗi NAV tham chiếu do server tính; chưa có thì null. */
export function equalQuarterPct(run: Pick<CycleRun, "series">, quarter: number): number | null {
  const e = run.series.equal;
  if (quarter < 1 || quarter >= e.length || !e[quarter - 1]) return null;
  return (e[quarter] / e[quarter - 1] - 1) * 100;
}
