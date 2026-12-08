// Thống Đốc Ngân Hàng: Cân Bằng Lãi Suất (#103): luật, mô hình tất định, thưởng và lưu ở trình duyệt.
// Biến cố và kịch bản khủng hoảng ở governorEvents.ts. Mô hình: chỉ số mới = chỉ số cũ + cú sốc của biến cố + tác động
// của quyết định (POLICY); không ngẫu nhiên, không gọi mạng. Kỷ lục, biến cố đã gặp chỉ lưu localStorage; Hạt Mầm cộng
// vào ví chung ở server (lib/games/arcade.ts, trần PLAY_MAX["governor"] = 50 ở wyckoff/arcade.py).
import { fmtDec1, fmtDec2, fmtInt } from "@/lib/format";
import { CRISES, EVENTS, RANDOM_START, RANDOM_START_RATE, type CrisisId, type GovEvent, type Macro, type Policy } from "./governorEvents";

export const QUARTERS = 6;
export const QUARTER_SECONDS = 45;
export const WARN_SECONDS = 10;
export const RATE_STEP = 0.5;
/** +5 Hạt Mầm mỗi quý kết thúc với cả 3 chỉ số an toàn, +20 khi an toàn đủ 6 quý (danh hiệu Thống Đốc Bản Lĩnh) */
export const SEEDS_PER_SAFE = 5;
export const TITLE_BONUS = 20;
export const MAX_SEEDS = QUARTERS * SEEDS_PER_SAFE + TITLE_BONUS;
export const TITLE = "Thống Đốc Bản Lĩnh";

/** Tác động của quyết định lên chỉ số mô phỏng trong một quý (tăng lãi suất 0,5%: hạ nhiệt cả ba) */
export const POLICY: Record<Policy, Macro> = {
  up: { gdp: -0.8, cpi: -0.9, fx: -1.8 },
  hold: { gdp: 0, cpi: 0, fx: 0 },
  cut: { gdp: 0.8, cpi: 0.9, fx: 1.8 },
};

export const POLICIES: { id: Policy; key: string; label: string; short: string; delta: number }[] = [
  { id: "up", key: "1", label: "Tăng lãi suất", short: "Tăng", delta: RATE_STEP },
  { id: "hold", key: "2", label: "Giữ nguyên", short: "Giữ", delta: 0 },
  { id: "cut", key: "3", label: "Hạ lãi suất", short: "Hạ", delta: -RATE_STEP },
];
export const POLICY_SHORT: Record<Policy, string> = { up: "Tăng", hold: "Giữ", cut: "Hạ" };

export type MetricKey = keyof Macro;
/** Vùng an toàn và khung vẽ của từng thanh (thang mô phỏng) */
export const METRICS: { key: MetricKey; name: string; short: string; safe: [number, number]; range: [number, number]; hint: string }[] = [
  { key: "gdp", name: "Tăng trưởng GDP", short: "GDP", safe: [5.5, 7.5], range: [3.5, 9.5], hint: "Thấp quá là suy thoái, cao quá là quá nóng" },
  { key: "cpi", name: "Lạm phát CPI", short: "CPI", safe: [2, 4.5], range: [0, 6.5], hint: "Trần 4,5% theo mục tiêu điều hành" },
  { key: "fx", name: "Tỷ giá USD/VND", short: "Tỷ giá", safe: [-3, 3], range: [-6, 6], hint: "Biến động tối đa ±3% so với đầu ván" },
];
/** Tỷ giá mốc đầu ván để quy đổi % ra đồng/USD (minh họa) */
export const FX_BASE = 25400;

export type Mode = "random" | CrisisId;

export type Run = { mode: Mode; name: string; start: Macro; startRate: number; rateName: string; events: GovEvent[]; outcome: string | null };

export type QuarterResult = {
  event: GovEvent;
  /** null: hết giờ, tính là Giữ nguyên */
  choice: Policy | null;
  before: Macro;
  after: Macro;
  rate: number;
  optimal: boolean;
  safe: boolean;
  /** Chỉ số ra khỏi vùng an toàn sau quý */
  breaches: MetricKey[];
  seeds: number;
};

const round1 = (x: number) => Math.round(x * 10) / 10;

/** Chỉ số sau một quý: cũ + cú sốc + tác động của quyết định (hết giờ là Giữ nguyên). */
export function step(m: Macro, e: GovEvent, choice: Policy | null): Macro {
  const p = POLICY[choice ?? "hold"];
  return { gdp: round1(m.gdp + e.shock.gdp + p.gdp), cpi: round1(m.cpi + e.shock.cpi + p.cpi), fx: round1(m.fx + e.shock.fx + p.fx) };
}

/** Chỉ số tạm sau cú sốc, trước quyết định: thanh hiện vệt "sức ép" của biến cố */
export function afterShock(m: Macro, e: GovEvent): Macro {
  return step(m, e, "hold");
}

export function breachesOf(m: Macro): MetricKey[] {
  return METRICS.filter((x) => m[x.key] < x.safe[0] - 1e-9 || m[x.key] > x.safe[1] + 1e-9).map((x) => x.key);
}

export function resolveQuarter(before: Macro, rate: number, e: GovEvent, choice: Policy | null): QuarterResult {
  const after = step(before, e, choice);
  const breaches = breachesOf(after);
  const delta = POLICIES.find((p) => p.id === (choice ?? "hold"))!.delta;
  return {
    event: e, choice, before, after, rate: Math.round((rate + delta) * 100) / 100,
    optimal: (choice ?? "hold") === e.best && choice !== null, safe: breaches.length === 0, breaches,
    seeds: breaches.length === 0 ? SEEDS_PER_SAFE : 0,
  };
}

export const allSafe = (rs: QuarterResult[]) => rs.length === QUARTERS && rs.every((r) => r.safe);
export const totalSeeds = (rs: QuarterResult[]) => rs.reduce((s, r) => s + r.seeds, 0) + (allSafe(rs) ? TITLE_BONUS : 0);

/** Danh hiệu theo số quý an toàn */
export function rankOf(rs: QuarterResult[]): { title: string; note: string } {
  const safe = rs.filter((r) => r.safe).length;
  if (allSafe(rs)) return { title: TITLE, note: "Giữ cả ba chỉ số trong vùng an toàn suốt 6 quý." };
  if (safe >= 4) return { title: "Phó Thống Đốc Vững Tay", note: "Đa số quý an toàn, còn vài quyết định chệch nhịp." };
  return { title: "Thống Đốc Tập Sự", note: "Nền kinh tế chao đảo nhiều quý. Đọc lại lời Cố vấn và thử lại nhé." };
}

// ---------- Chọn bộ biến cố ----------

const SEEN_KEY = "mamola.governor.seen";
const BEST_KEY = "mamola.governor.best";

export function readSeen(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function markSeen(ids: string[]) {
  try {
    const seen = [...new Set([...readSeen(), ...ids])];
    // Đã gặp đủ 8 biến cố thì bắt đầu vòng mới, giữ lại bộ vừa chơi để lượt sau ưu tiên phần còn lại
    localStorage.setItem(SEEN_KEY, JSON.stringify(seen.length >= EVENTS.length ? ids : seen));
  } catch {
    /* trình duyệt chặn localStorage: bỏ qua */
  }
}

export function readBest(): number {
  try {
    const v = Number(localStorage.getItem(BEST_KEY));
    return Number.isFinite(v) && v > 0 ? v : 0;
  } catch {
    return 0;
  }
}

export function saveBest(v: number): number {
  const best = Math.max(readBest(), v);
  try {
    localStorage.setItem(BEST_KEY, String(best));
  } catch {
    /* bỏ qua */
  }
  return best;
}

function shuffle<T>(xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Bộ 6 quý: ngẫu nhiên ưu tiên biến cố chưa gặp (mọi thứ tự đều qua được nếu chọn tối ưu), khủng hoảng theo thứ tự lịch sử */
export function makeRun(mode: Mode, seen: string[] = []): Run {
  if (mode === "random") {
    const fresh = shuffle(EVENTS.filter((e) => !seen.includes(e.id)));
    const old = shuffle(EVENTS.filter((e) => seen.includes(e.id)));
    return { mode, name: "Biến cố ngẫu nhiên", start: RANDOM_START, startRate: RANDOM_START_RATE, rateName: "Lãi suất điều hành",
      events: [...fresh, ...old].slice(0, QUARTERS), outcome: null };
  }
  const c = CRISES.find((x) => x.id === mode)!;
  return { mode, name: c.name, start: c.start, startRate: c.startRate, rateName: c.rateName, events: c.events, outcome: c.outcome };
}

// ---------- Định dạng ----------

export const fmtMetric = (k: MetricKey, v: number) => (k === "fx" ? `${v > 0 ? "+" : ""}${fmtDec1(v)}%` : `${fmtDec1(v)}%`);
/** Tỷ giá quy đổi ra đồng/USD, làm tròn 10 đồng */
export const fxVnd = (fx: number) => fmtInt(Math.round((FX_BASE * (1 + fx / 100)) / 10) * 10);
export const fmtRateValue = (r: number) => `${fmtDec2(r)}%`;
export const fmtDelta = (v: number) => (v === 0 ? "0" : `${v > 0 ? "+" : ""}${fmtDec1(v)}`);
