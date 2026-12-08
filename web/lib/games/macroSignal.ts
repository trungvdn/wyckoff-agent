// Tín Hiệu Vĩ Mô: Sóng Ngành Nào Lên? (#103): luật, điểm Combo Streak, Hạt Mầm, chọn bộ 5 bản tin và lưu ở trình duyệt.
// Bản tin ở macroSignalCases.ts. Không gọi mạng khi chơi; kỷ lục và bản tin đã gặp chỉ lưu localStorage; Hạt Mầm cộng vào ví
// chung ở server (lib/games/arcade.ts, trần PLAY_MAX["signal"] = 45 ở wyckoff/arcade.py). docs/games.md#tín-hiệu-vĩ-mô.
import { fmtDec1, fmtDec2, fmtInt } from "@/lib/format";
import { CASES, type Indicator, type SectorId, type SignalCase } from "./macroSignalCases";

export const ROUNDS = 5;
export const ROUND_SECONDS = 45;
export const WARN_SECONDS = 10;
/** Điểm gốc mỗi câu đúng, nhân hệ số Combo; mỗi giây còn lại cộng thêm */
export const BASE_POINTS = 100;
export const SECOND_POINTS = 2;
/** Hệ số Combo theo số câu đúng liên tiếp tính cả câu này: 1, 2, 3, 4, 5+ */
export const COMBO = [1, 1.5, 2, 2.5, 3] as const;
/** Hạt Mầm: +7 mỗi câu đúng, +10 khi đúng đủ 5/5; tối đa 45 */
export const SEEDS_PER_HIT = 7;
export const PERFECT_BONUS = 10;
export const MAX_SEEDS = ROUNDS * SEEDS_PER_HIT + PERFECT_BONUS;
export const PERFECT_TITLE = "Nhà Chiến Lược Vĩ Mô";

export type Run = { cases: SignalCase[] };

export type RoundResult = {
  case: SignalCase;
  /** null: hết giờ */
  choice: SectorId | null;
  correct: boolean;
  secondsLeft: number;
  /** Chuỗi đúng liên tiếp sau câu này và hệ số đã áp */
  streak: number;
  multiplier: number;
  points: number;
};

/** Hệ số Combo cho chuỗi đúng liên tiếp `streak` (tính cả câu vừa đúng). */
export const comboOf = (streak: number) => (streak <= 0 ? 1 : COMBO[Math.min(streak, COMBO.length) - 1]);

/** Chấm một vòng: đúng thì điểm = 100 × hệ số + 2 × giây còn lại (làm tròn), sai hoặc hết giờ thì 0 và mất chuỗi. */
export function resolveRound(c: SignalCase, choice: SectorId | null, secondsLeft: number, prevStreak: number): RoundResult {
  const correct = choice === c.answer;
  const streak = correct ? prevStreak + 1 : 0;
  const multiplier = correct ? comboOf(streak) : 1;
  const left = Math.max(0, Math.min(ROUND_SECONDS, Math.floor(secondsLeft)));
  const points = correct ? Math.round(BASE_POINTS * multiplier + SECOND_POINTS * left) : 0;
  return { case: c, choice, correct, secondsLeft: left, streak, multiplier, points };
}

export const totalPoints = (rs: RoundResult[]) => rs.reduce((s, r) => s + r.points, 0);
export const hits = (rs: RoundResult[]) => rs.filter((r) => r.correct).length;
export const bestStreak = (rs: RoundResult[]) => rs.reduce((m, r) => Math.max(m, r.streak), 0);
export const isPerfect = (rs: RoundResult[]) => rs.length === ROUNDS && hits(rs) === ROUNDS;
export const seedsOf = (rs: RoundResult[]) => hits(rs) * SEEDS_PER_HIT + (isPerfect(rs) ? PERFECT_BONUS : 0);

/** Danh hiệu cuối ván theo số câu đúng */
export function rankOf(rs: RoundResult[]): { title: string; note: string } {
  const n = hits(rs);
  if (n === ROUNDS) return { title: PERFECT_TITLE, note: "Đọc đúng cả 5 cú hích vĩ mô và lần ra nhóm ngành hưởng lợi trực tiếp nhất." };
  if (n >= 3) return { title: "Nhà Phân Tích Vĩ Mô", note: "Bạn nắm được phần lớn cơ chế truyền dẫn. Xem lại các vòng chưa đúng bên dưới." };
  return { title: "Người Đọc Tin Tập Sự", note: "Hãy lần theo từng mắt xích: tín hiệu thay đổi chi phí hay doanh thu của ai trước tiên?" };
}

// ---------- Chọn bộ bản tin ----------

const SEEN_KEY = "mamola.signal.seen";
const BEST_KEY = "mamola.signal.best";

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
    // Đã gặp đủ 8 bản tin thì bắt đầu vòng mới, giữ bộ vừa chơi để lượt sau ưu tiên phần còn lại
    localStorage.setItem(SEEN_KEY, JSON.stringify(seen.length >= CASES.length ? ids : seen));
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

function shuffle<T>(xs: readonly T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Bộ 5 bản tin: ưu tiên bản tin chưa gặp; thứ tự 3 nhóm ngành trộn lại để đáp án không cố định một phím. */
export function makeRun(seen: string[] = [], pool: SignalCase[] = CASES): Run {
  const fresh = shuffle(pool.filter((c) => !seen.includes(c.id)));
  const old = shuffle(pool.filter((c) => seen.includes(c.id)));
  const cases = [...fresh, ...old].slice(0, ROUNDS).map((c) => ({ ...c, options: shuffle(c.options) as SignalCase["options"] }));
  return { cases };
}

// ---------- Định dạng ----------

const byDigits = (v: number, d: 0 | 1 | 2) => (d === 0 ? fmtInt(v) : d === 1 ? fmtDec1(v) : fmtDec2(v));

/** Giá trị chỉ số: "4,00%", "26.150 đồng", "52,4 điểm" */
export const fmtIndicator = (i: Indicator) => `${byDigits(i.value, i.digits)}${i.unit}`;

/** Thay đổi có dấu: "-0,5 điểm %", "+25%", "0 điểm %" (số 0 không có dấu) */
export function fmtChange(i: Indicator): string {
  const n = Math.abs(i.change) >= 10 || Number.isInteger(i.change) ? fmtInt(i.change) : fmtDec1(i.change);
  const sign = i.change > 0 ? "+" : "";
  return `${sign}${n}${i.changeUnit === "%" ? "%" : ` ${i.changeUnit}`}`;
}

export const direction = (i: Indicator): "up" | "down" | "flat" => (i.change > 0 ? "up" : i.change < 0 ? "down" : "flat");

/** Hệ số Combo dạng "×1,5" */
export const fmtCombo = (m: number) => `×${Number.isInteger(m) ? fmtInt(m) : fmtDec1(m)}`;
