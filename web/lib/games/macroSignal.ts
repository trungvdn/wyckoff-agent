// Tín Hiệu Vĩ Mô (#103): kết quả ván, danh hiệu và kỷ lục ở trình duyệt. Luật và tin ở macroSignalCases.ts. Hạt Mầm cộng vào ví
// chung ở server (lib/games/arcade.ts, trần PLAY_MAX["signal"] = 45 ở wyckoff/arcade.py). docs/games.md#tín-hiệu-vĩ-mô.
import { LIVES, NOISES, SIGNALS, STAGES, WHOLE_BONUS, maxGain, type Flags, type Stage } from "./macroSignalCases";

/** Bản luật ghi ở `detail` của lượt chơi: server chỉ xếp hạng ván cùng luật (SIGNAL_RULES ở wyckoff/arcade.py) */
export const RULES = 2;
export const MAX_SEEDS = 45;
export const CAPTAIN = "Thuyền Trưởng Vĩ Mô";

export type StageLog = { stage: Stage; flags: Flags; gain: number; lost: number };

export const livesLeft = (log: StageLog[]) => Math.max(0, LIVES - log.reduce((n, l) => n + l.lost, 0));
export const gained = (log: StageLog[]) => log.reduce((n, l) => n + l.gain, 0);
export const isWhole = (log: StageLog[]) => log.length === STAGES.length && livesLeft(log) === LIVES;
export const seedsOf = (log: StageLog[]) => Math.min(MAX_SEEDS, gained(log) + (isWhole(log) ? WHOLE_BONUS : 0));

export function rankOf(log: StageLog[]): string {
  if (livesLeft(log) === 0) return "Đắm giữa dòng tin";
  const rate = gained(log) / log.reduce((n, l) => n + maxGain(l.stage), 0);
  return isWhole(log) && rate >= 0.85 ? CAPTAIN : rate >= 0.6 ? "Hoa Tiêu Vững Tay" : "Thủy Thủ Tập Sự";
}

// ---------- Lưu ở trình duyệt (khóa mới: điểm và tin của luật cũ không dùng lại) ----------

const SEEN_KEY = "mamola.signal.seen2";
const BEST_KEY = "mamola.signal.best2";

export function readSeen(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function markSeen(voyage: Stage[]) {
  const now = voyage.flatMap((s) => s.news.map((n) => n.title));
  try {
    const seen = [...new Set([...readSeen(), ...now])];
    // Gặp đủ mọi tin thì bắt đầu vòng mới, giữ lại bộ vừa chơi
    localStorage.setItem(SEEN_KEY, JSON.stringify(seen.length >= SIGNALS.length + NOISES.length ? now : seen));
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
