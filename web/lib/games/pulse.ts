// Dự Đoán Phiên Mai (#103, docs/games.md#dự-đoán-phiên-mai): kiểu dữ liệu của /api/games/pulse* và vài phép tính hiển thị. Server giữ
// luật (mốc chia ô, phần hái theo số hạt, cách gieo của hệ thống), cửa sổ phiếu, chấm, Hạt Mầm. File này không import gì để test chạy được.

/** Số hạt ở 5 ô của hai luống: [chỉ số, khối lượng] */
export type PulsePlots = number[][];

export interface PulseBed {
  id: "index" | "volume";
  title: string;
  zones: { label: string; range: string }[];
  /** 4 mốc % chia 5 ô, đúng mốc thì thuộc ô bên trái */
  edges: number[];
}

export interface PulseStrip {
  /** Phiên cuối của dải */
  day: string;
  /** % thay đổi VN-Index */
  index: number[];
  /** Khối lượng so với trung bình 20 phiên (1 = bằng trung bình) */
  volume: number[];
}

export interface PulseMachine {
  plots: PulsePlots;
  /** Số lần trên 100 phiên cũ giống nhất rơi vào từng ô */
  chances: number[][];
}

/** Một phiên: phiếu, dải lịch sử, và khi đã chốt sổ thì cách gieo của hệ thống, khi đã chấm thì ô trúng. */
export interface PulseRound {
  day: string;
  plots: PulsePlots;
  strip: PulseStrip | null;
  machine: PulseMachine | null;
  win?: number[];
  pct?: number[];
}

export interface PulseSession {
  /** Phiên được dự đoán */
  day: string;
  /** Phiên liền trước ("nay" trên luống khối lượng) */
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
  /** % hạt của mọi người ở từng ô; null khi chưa đủ phiếu */
  pct: number[][] | null;
}

export interface PulseLast {
  day: string;
  /** Phiếu ba câu gieo trước khi đổi luật: không có `round` */
  legacy: boolean;
  status: "pending" | "resolved";
  results_at: string;
  correct: number | null;
  seeds: number | null;
  round: PulseRound | null;
}

export interface PulseBoardRow { rank: number; name: string; seeds: number; avg: number; sessions: number; me: boolean }

export interface PulseView {
  now: string;
  session: PulseSession;
  beds: PulseBed[];
  /** Ô trúng có n hạt thì hái được yields[n] Hạt Mầm */
  yields: number[];
  strip: PulseStrip | null;
  /** `plots` null: phiếu ba câu cũ của phiên này */
  mine: { plots: PulsePlots | null; updated: string } | null;
  crowd: PulseCrowd | null;
  streak: number;
  seeds: number;
  last: PulseLast | null;
  history: { day: string; correct: number | null; seeds: number | null; resolved: boolean }[];
  board: { week: "this" | "last"; from: string; sessions: number; sample: boolean; rows: PulseBoardRow[]; me: PulseBoardRow | null };
  dev: boolean;
}

export interface PulsePractice { beds: PulseBed[]; yields: number[]; rounds: Omit<PulseRound, "plots">[] }

export interface PulseSummary {
  now: string;
  day: string;
  status: "open" | "waiting";
  opens_at: string;
  lock_at: string;
  voted: boolean;
  streak: number;
  last: { day: string; status: "pending" | "resolved"; seeds: number | null } | null;
}

export interface PulseSimulation { round: PulseRound; seeds: number; total: number }

export const MAX_SEEDS = 30;
export const EMPTY_PLOTS: PulsePlots = [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]];

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

/** Số hạt chưa gieo của cả hai luống. */
export const seedsLeft = (plots: PulsePlots, yields: number[]): number => sum(plots.map((bed) => yields.length - 1 - sum(bed)));

/** Hạt Mầm hái được khi bướm đậu ở các ô `win`. */
export const harvestOf = (plots: PulsePlots, win: number[], yields: number[]): number => sum(win.map((z, bed) => yields[plots[bed][z]]));

export function harvestTitle(seeds: number): string {
  return seeds >= 20 ? "Mùa bội thu!" : seeds >= 12 ? "Được mùa!" : seeds > 0 ? "Cũng có hoa" : "Mất mùa";
}

const SEEN_KEY = "mamola.pulse.seen";

/** Phiên đã xem màn trời sáng (chỉ để không tự mở lại), lưu trên trình duyệt. */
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
