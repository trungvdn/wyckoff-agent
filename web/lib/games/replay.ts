// Bắt Nhịp Sóng Wyckoff (#103, docs/games.md): kiểu dữ liệu, điểm, lời giải thích, sổ sóng và kỷ lục ở trình duyệt.
// Sóng, đáp án, khoảng cách tới biên và lời gọi của hệ thống do server tính (wyckoff/replay_bank.py); lượt chơi được chấm
// lại ở server từ 5 lời gọi. Ở đây chỉ tra sẵn để hiện ngay.

export type WaveFamily = "sos" | "utad" | "sow" | "spring";
export type WaveBar = { o: number; h: number; l: number; c: number; v: number };
/** `w`: số nến đã chờ (0 tới 3); `out`: gọi Đi tiếp */
export type WaveCall = { w: number; out: boolean };
export type Wave = {
  id: string; family: WaveFamily; symbol: string; /** dd/mm/yyyy, rỗng ở sóng tổng hợp */ date: string;
  support: number; resistance: number; /** Độ rung, nghìn đồng */ atr: number; bars: WaveBar[];
  /** Đáp án: true là Đi tiếp */
  real: boolean;
  /** Giá đóng cửa sau 0..3 nến chờ cách biên bao nhiêu độ rung; dương là ở ngoài vùng */
  beyond: number[];
  /** `near`: hết lượt chờ mà giá vẫn sát mép bờ */
  system: WaveCall & { near: boolean };
};
export type WaveRules = { version: number; points: number[]; penalty: number; near: number; rounds: number; seeds_per_win: number };
export type ReplayRoundResponse = { source: "real" | "synthetic"; rules: WaveRules; waves: Wave[]; total: number; unseen: number };

/** Nến vượt biên trong `bars`, và số nến tới lúc chấm (LEAD_BARS, FUTURE_BARS ở server) */
export const LEAD = 30;
export const JUDGE = 10;
export const MAX_WAIT = 3;
export const ROUNDS = 5;
/** Luật để hiện ở sảnh trước khi tải lượt đầu; lúc chơi dùng `rules` server trả */
export const DEFAULT_RULES: WaveRules = { version: 2, points: [100, 90, 80, 70], penalty: 50, near: 0.5, rounds: ROUNDS, seeds_per_win: 10 };

export const FAMILIES: WaveFamily[] = ["sos", "utad", "sow", "spring"];
export const FAMILY_TEXT: Record<WaveFamily, { name: string; shape: string }> = {
  sos: { name: "SOS", shape: "Vượt đỉnh rồi đi tiếp" },
  utad: { name: "UTAD", shape: "Vượt đỉnh rồi rơi lại" },
  sow: { name: "SOW", shape: "Thủng đáy rồi đi tiếp" },
  spring: { name: "Spring", shape: "Thủng đáy rồi bật lại" },
};
export const isUp = (f: WaveFamily) => f === "sos" || f === "utad";
export const callName = (out: boolean) => (out ? "Đi tiếp" : "Quay lại");

export const pointsOf = (w: Wave, call: WaveCall, rules: WaveRules) => (call.out === w.real ? rules.points[call.w] : -rules.penalty);

export type WaveLog = { wave: Wave; mine: WaveCall; points: number; system: number };
export const totalOf = (log: WaveLog[], who: "points" | "system") => log.reduce((n, x) => n + x[who], 0);
export const winsOf = (log: WaveLog[]) => log.filter((x) => x.points > 0).length;

/** Gọi khi giá còn sát mép bờ dù vẫn chờ được */
export const calledNear = (x: WaveLog, rules: WaveRules) => x.mine.w < MAX_WAIT && Math.abs(x.wave.beyond[x.mine.w]) < rules.near;

/** Vì sao hệ thống gọi như vậy, và lời gọi của người chơi khác ở đâu. */
export function explain(x: WaveLog, rules: WaveRules): string {
  const { wave, mine } = x;
  const { system } = wave;
  const at = system.out ? "ở hẳn ngoài vùng" : "nằm hẳn trong vùng";
  const text = [system.near
    ? `Hệ thống chờ cả ${MAX_WAIT} nến, giá vẫn sát mép bờ nên đành gọi ${callName(system.out)}.`
    : system.w === 0
      ? `Hệ thống gọi ${callName(system.out)} ngay: nến đóng cửa đã ${at}.`
      : `Hệ thống chờ ${system.w} nến vì giá còn sát mép bờ, rồi gọi ${callName(system.out)} khi nến đóng cửa ${at}.`];
  const near = calledNear(x, rules);
  if (x.system < 0) text.push("Lần này hệ thống sai: đọc kỹ vẫn gặp sóng xấu, khoảng 3 trên 10 lần.");
  else if (x.points < 0) {
    text.push(near ? "Bạn gọi lúc giá còn sát mép, chưa đủ rõ."
      : mine.out !== wave.beyond[mine.w] > 0 ? "Bạn gọi ngược phía nến đóng cửa." : "Tới nến bạn gọi thì giá đã tạm đổi phía.");
  }
  if (x.points > 0 && near) text.push("Bạn gọi đúng khi giá còn sát mép: có phần may.");
  return text.join(" ");
}

export function titleOf(score: number): string {
  return score >= 350 ? "Bạn bắt đúng nhịp!" : score >= 200 ? "Bạn đã vào tới bờ" : score >= 80 ? "Gần tới bờ rồi" : "Sóng quật hơi mạnh";
}

/** Một câu về thói quen gọi của người chơi trong lượt. */
export function habitOf(log: WaveLog[], rules: WaveRules): string {
  const early = log.filter((x) => calledNear(x, rules)).length;
  const late = log.filter((x) => x.wave.beyond.slice(0, x.mine.w).some((z) => Math.abs(z) >= rules.near)).length;
  // Gọi ngược phía nến đóng cửa đã rời hẳn mép bờ
  const against = log.filter((x) => { const z = x.wave.beyond[x.mine.w]; return Math.abs(z) >= rules.near && x.mine.out !== z > 0; }).length;
  if (against >= 2) return `${against} lần bạn gọi ngược phía nến đóng cửa. Lần tới thử đi theo phía giá đã chọn.`;
  if (early >= 2) return `${early} lần bạn gọi khi giá còn sát mép bờ. Lần tới thử chờ thêm một nến.`;
  if (late >= 2) return `${late} lần bạn chờ dù nến đã rời hẳn mép bờ. Gọi sớm hơn sẽ đi xa hơn.`;
  if (winsOf(log) < 3) return "Bạn gọi khá đúng lúc, lần này gặp sóng khó. Thử lượt nữa nhé.";
  return "Bạn thường gọi khi giá vừa rời hẳn mép bờ. Giữ nhịp này nhé.";
}

// ---------------------------------------------------------------- lưu ở trình duyệt

const BEST_KEY = "mamola.replay.best2";      // mét; khóa cũ `mamola.replay.best` là điểm của luật cũ
const SEEN_KEY = "mamola.replay.seen2";
const BOOK_KEY = "mamola.replay.book";
/** Giữ tối đa ngần này mã sóng đã chơi (mới nhất), nhỏ hơn giới hạn 3.000 của API */
const SEEN_MAX = 2500;

function readList(key: string): string[] {
  try {
    const xs = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(xs) ? xs.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Trình duyệt chặn lưu: chỉ mất kỷ lục, sổ sóng ở máy này
  }
}

export const readSeen = () => readList(SEEN_KEY);
export const markSeen = (ids: string[]) => write(SEEN_KEY, JSON.stringify([...readSeen().filter((x) => !ids.includes(x)), ...ids].slice(-SEEN_MAX)));

/** Sổ sóng: các dáng đã gặp, dạng chuỗi "sos,spring" để dùng với useSyncExternalStore. */
export const readBook = () => FAMILIES.filter((f) => readList(BOOK_KEY).includes(f)).join(",");
export const addToBook = (f: WaveFamily) => write(BOOK_KEY, JSON.stringify([...new Set([...readList(BOOK_KEY), f])]));

/** Quãng đường xa nhất (mét); null khi chưa chơi. */
export function readBest(): number | null {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    return raw == null || !Number.isFinite(Number(raw)) ? null : Number(raw);
  } catch {
    return null;
  }
}
export const saveBest = (score: number) => write(BEST_KEY, String(Math.max(readBest() ?? score, score)));
