// Dự Đoán Phiên Mai (#103, docs/games.md#dự-đoán-phiên-mai): kiểu dữ liệu của /api/games/pulse*. Server tính cửa sổ phiếu,
// chấm, Hạt Mầm, tỷ lệ cộng đồng và bảng tuần; giao diện chỉ hiển thị.

export type PulseQuestionId = "index" | "sector" | "volume";
export type PulseTone = "pos" | "flat" | "neg";
export type PulsePicks = Record<PulseQuestionId, string>;

export interface PulseOption { id: string; label: string; hint: string; tone: PulseTone }
export interface PulseQuestion { id: PulseQuestionId; title: string; options: PulseOption[] }

export interface PulseSession {
  /** Phiên được dự đoán */
  day: string;
  /** Phiên liền trước ("hôm nay" trong câu hỏi) */
  ref_day: string;
  opens_at: string;
  lock_at: string;
  results_at: string;
  /** open: đang nhận phiếu; waiting: 08:45–15:00 của một phiên, phiếu phiên sau chưa mở */
  status: "open" | "waiting";
}

export interface PulseCrowd {
  total: number;
  /** Số liệu mẫu của máy phát triển (WYCKOFF_PULSE_DEV=1) */
  sample: boolean;
  /** null khi chưa đủ phiếu để hiện tỷ lệ */
  pct: Record<PulseQuestionId, Record<string, number>> | null;
}

export interface PulseAnswers { index: string; sector: string[]; volume: string }

export interface PulseStats {
  index: { close: number; prev_close: number; change: number; change_pct: number };
  volume: { now: number; prev: number; change_pct: number | null };
  sectors: { id: string; label: string; value_pct: number | null; price_pct: number | null }[];
}

export interface PulseLast {
  day: string;
  picks: PulsePicks;
  status: "pending" | "resolved";
  results_at: string;
  correct?: number;
  seeds?: number;
  answers?: PulseAnswers;
  hits?: Record<PulseQuestionId, boolean>;
  stats?: PulseStats;
}

export interface PulseBoardRow { rank: number; name: string; correct: number; total: number; pct: number; sessions: number; me: boolean }

export interface PulseView {
  now: string;
  session: PulseSession;
  questions: PulseQuestion[];
  rewards: { correct: number; seeds: number }[];
  mine: (PulsePicks & { updated: string }) | null;
  crowd: PulseCrowd;
  bulletin: { day: string; items: string[]; sectors: Record<string, number | null> } | null;
  streak: number;
  seeds: number;
  oracle: { badge: string; count: number };
  last: PulseLast | null;
  history: { day: string; correct: number | null; seeds: number | null; resolved: boolean }[];
  board: { week: "this" | "last"; from: string; sessions: number; sample: boolean; rows: PulseBoardRow[]; me: PulseBoardRow | null };
  dev: boolean;
}

export interface PulseSummary {
  now: string;
  day: string;
  status: "open" | "waiting";
  opens_at: string;
  lock_at: string;
  voted: boolean;
  streak: number;
  last: { day: string; status: "pending" | "resolved"; correct: number | null; seeds: number | null } | null;
}

export interface PulseSimulation {
  day: string;
  picks: PulsePicks;
  answers: PulseAnswers;
  hits: Record<PulseQuestionId, boolean>;
  correct: number;
  seeds: number;
  total: number;
  simulated: true;
  badge: string | null;
}

/** Kết quả hiển thị ở màn Trả kết quả: phiếu đã chấm thật hoặc bản giả lập của máy phát triển. */
export interface PulseOutcome {
  day: string;
  picks: PulsePicks;
  answers: PulseAnswers;
  hits: Record<PulseQuestionId, boolean>;
  correct: number;
  seeds: number;
  simulated: boolean;
}

export const QUESTION_IDS: PulseQuestionId[] = ["index", "sector", "volume"];
export const MAX_SEEDS = 30;

/** Màu chữ, viền, nền nhẹ theo sắc thái lựa chọn: tăng xanh ngọc, đi ngang vàng tham chiếu, giảm đỏ. */
export const TONE: Record<PulseTone, { text: string; ring: string; tab: string; soft: string; bar: string }> = {
  pos: { text: "text-pos", ring: "border-pos", tab: "before:border-pos", soft: "bg-pos/10", bar: "bg-pos" },
  flat: { text: "text-ref", ring: "border-ref", tab: "before:border-ref", soft: "bg-ref/10", bar: "bg-ref" },
  neg: { text: "text-neg", ring: "border-neg", tab: "before:border-neg", soft: "bg-neg/10", bar: "bg-neg" },
};

/** Nhãn lựa chọn theo mã (đáp án câu nhóm ngành có thể có nhiều nhóm bằng nhau). */
export function optionLabel(questions: PulseQuestion[], q: PulseQuestionId, id: string | string[] | undefined): string {
  if (id == null) return "—";
  const ids = Array.isArray(id) ? id : [id];
  const opts = questions.find((x) => x.id === q)?.options ?? [];
  return ids.map((i) => opts.find((o) => o.id === i)?.label ?? i).join(", ") || "—";
}

export function outcomeOf(last: PulseLast): PulseOutcome | null {
  if (last.status !== "resolved" || !last.answers || !last.hits) return null;
  return { day: last.day, picks: last.picks, answers: last.answers, hits: last.hits, correct: last.correct ?? 0,
    seeds: last.seeds ?? 0, simulated: false };
}

const SEEN_KEY = "mamola.pulse.seen";

/** Phiên đã xem màn kết quả (chỉ để không tự mở lại), lưu trên trình duyệt. */
export function resultSeen(day: string): boolean {
  try {
    return window.localStorage.getItem(SEEN_KEY) === day;
  } catch {
    return true;
  }
}

export function markResultSeen(day: string): void {
  try {
    window.localStorage.setItem(SEEN_KEY, day);
  } catch {
    // trình duyệt chặn localStorage: lần sau vẫn tự mở, không sao
  }
}
