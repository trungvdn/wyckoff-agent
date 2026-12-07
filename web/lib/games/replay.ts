// Bắt Nhịp Sóng Wyckoff (#103): kịch bản, chọn lượt chơi, tính điểm, danh hiệu.
// Kịch bản chính là biểu đồ thật của các mã trong cache/ do `POST /api/games/replay/round` trả (wyckoff/replay_bank.py,
// đáp án theo diễn biến thật 15 phiên sau). Server chưa có ngân hàng hoặc lỗi mạng thì dùng 10 kịch bản tổng hợp đi kèm
// (`scripts/build_replay_scenarios.py`, kiểm ở `tests/test_replay_scenarios.py`). Điểm, kỷ lục và danh sách kịch bản
// đã chơi chỉ lưu ở trình duyệt.
import data from "./replayScenarios.json";

export type ReplayAction = "BUY" | "HOLD" | "SELL";
export type ReplayBar = { o: number; h: number; l: number; c: number; v: number };
export type ReplayScenario = {
  id: string;
  patternName: string;
  correctAction: ReplayAction;
  /** Biên vùng giao dịch (nghìn đồng), vẽ nét đứt gợi ý cho người mới */
  support: number;
  resistance: number;
  initialCandles: ReplayBar[];
  futureCandles: ReplayBar[];
  /** % thay đổi từ đóng cửa nến 35 tới đóng cửa nến 50 */
  priceChangePct: number;
  explanation: string;
  /** Các trường dưới chỉ có ở kịch bản biểu đồ thật */
  family?: ReplayFamily;
  /** success: giá đi đúng hướng mẫu hình (pha B: vẫn đi ngang); failed: ngược hướng; flat: chưa tới ±5% */
  outcome?: "success" | "failed" | "flat";
  symbol?: string;
  /** Phiên quyết định, dd/mm/yyyy */
  decisionDate?: string;
};

/** Kết quả `POST /api/games/replay/round`; `source: none` khi server chưa có ngân hàng kịch bản. */
export type ReplayRoundResponse = { source: "real" | "none"; scenarios: ReplayScenario[]; total: number; unseen: number };

export const SCENARIOS = (data as { scenarios: ReplayScenario[] }).scenarios;
export const ROUNDS = 5;
export const ROUND_SECONDS = 20;
export const WARN_SECONDS = 5;
/** Mỗi nến tương lai hiện sau 150 ms: 15 nến chạy khoảng 2,2 giây */
export const REPLAY_STEP_MS = 150;
export const POINTS_PER_WIN = 10;

export const ACTION_LABEL: Record<ReplayAction, string> = {
  BUY: "Mua vào",
  HOLD: "Đứng ngoài",
  SELL: "Bán / Tránh rủi ro",
};

export type ReplayFamily = "spring" | "utad" | "sos" | "lpsy" | "phase-b";

/** Mẫu hình của kịch bản: trường `family` (biểu đồ thật) hoặc phần trước số biến thể trong id ("phase-b-2" -> "phase-b"). */
export const familyOf = (s: ReplayScenario) => s.family ?? (s.id.replace(/-\d+$/, "") as ReplayFamily);

/** Ngưỡng đáp án của kịch bản thật (MOVE_PCT ở wyckoff/replay_bank.py): từ +5% Mua vào, từ -5% Bán, ở giữa Đứng ngoài. */
export const MOVE_PCT = 5;

/** Luật chấm của từng nút, hiện ở sảnh, ngay trên nút và trong Hướng dẫn: so giá đóng cửa 15 phiên sau với phiên 35. */
export const ACTION_RULE: Record<ReplayAction, string> = {
  BUY: `Đúng khi giá tăng từ ${MOVE_PCT}%`,
  HOLD: `Đúng khi giá đi trong ±${MOVE_PCT}%`,
  SELL: `Đúng khi giá giảm từ ${MOVE_PCT}%`,
};

/**
 * Kiến thức đi kèm từng mẫu hình cho thẻ kết quả và hộp Hướng dẫn: tín hiệu then chốt, bài học trong khóa Wyckoff
 * (`COURSE_LINKS` của `wyckoff/course.py`, nhóm và nhãn), và vì sao từng lựa chọn khác chưa phù hợp.
 */
export const PATTERN_GUIDE: Record<ReplayFamily, {
  name: string;
  side: "Tích lũy" | "Phân phối" | "Đi ngang";
  signals: string[];
  lesson: { group: "events" | "accumulation"; label: string };
  wrong: Partial<Record<ReplayAction, string>>;
}> = {
  spring: {
    name: "Spring",
    side: "Tích lũy",
    signals: ["Giá thủng hỗ trợ của vùng đi ngang", "Khối lượng thấp hơn trung bình: phía bán đã cạn", "Rút chân, đóng cửa lại trong vùng"],
    lesson: { group: "events", label: "Spring" },
    wrong: {
      HOLD: "Đứng ngoài an toàn nhưng bỏ lỡ vị trí có rủi ro thấp nhất của cả vùng tích lũy: mức sai nằm ngay dưới đáy Spring.",
      SELL: "Bán khi giá thủng hỗ trợ với khối lượng thấp là bán đúng lúc phía bán đã cạn; cú thủng không có lực theo sau thường là cái bẫy.",
    },
  },
  utad: {
    name: "UTAD",
    side: "Phân phối",
    signals: ["Giá vượt đỉnh vùng sau cao trào mua (BC)", "Khối lượng cạn dần khi vượt đỉnh", "Bóng trên dài, đóng cửa lại dưới kháng cự"],
    lesson: { group: "events", label: "UTAD" },
    wrong: {
      BUY: "Mua theo cú vượt đỉnh khi khối lượng không xác nhận là mắc đúng bẫy UTAD: cầu không đủ để giữ giá trên kháng cự.",
      HOLD: "Không mua là đúng, nhưng với người đang nắm giữ, UTAD là tín hiệu thoát hoặc giảm vị thế trước khi giá thủng hỗ trợ.",
    },
  },
  sos: {
    name: "SOS",
    side: "Tích lũy",
    signals: ["Nến tăng thân dài đóng cửa trên kháng cự", "Khối lượng bùng nổ, gấp nhiều lần trung bình", "Trước đó khối lượng cạn dần trong vùng tích lũy"],
    lesson: { group: "events", label: "SOS" },
    wrong: {
      HOLD: "Chờ thêm hợp với người thận trọng, nhưng SOS kèm khối lượng lớn cho thấy cầu đã kiểm soát; nhịp chỉnh LPS sau đó là cơ hội thứ hai.",
      SELL: "Bán khi cầu vừa thắng thế với khối lượng lớn là đi ngược dòng tiền lớn.",
    },
  },
  lpsy: {
    name: "LPSY",
    side: "Phân phối",
    signals: ["Đã có SOW: thủng hỗ trợ với khối lượng lớn", "Nhịp hồi biên độ hẹp, khối lượng thấp", "Không lấy lại được hỗ trợ cũ, nay là kháng cự"],
    lesson: { group: "events", label: "LPSY" },
    wrong: {
      BUY: "Nhịp hồi yếu dưới hỗ trợ cũ không phải đáy: mua ở đây là bắt dao rơi giữa pha giảm.",
      HOLD: "Không mua là đúng, nhưng với người còn cổ phiếu, LPSY là cơ hội thoát cuối trước nhịp giảm tiếp.",
    },
  },
  "phase-b": {
    name: "Pha B",
    side: "Đi ngang",
    signals: ["Giá dao động giữa hai biên, chưa có cú test biên rõ ràng", "Khối lượng lên xuống, không bên nào áp đảo", "Chưa có Spring, SOS hay UTAD"],
    lesson: { group: "accumulation", label: "B" },
    wrong: {
      BUY: "Mua giữa vùng đi ngang không có lợi thế: rủi ro và lợi nhuận kỳ vọng ngang nhau khi chưa có tín hiệu ở biên.",
      SELL: "Bán giữa vùng khi chưa có SOW hay UTAD là đoán hướng, không phải đọc tín hiệu.",
    },
  },
};

function shuffle<T>(xs: T[], rand: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Một lượt: mỗi mẫu hình một biến thể ngẫu nhiên, thứ tự xáo trộn, nên lượt nào cũng đủ 5 mẫu hình. */
export function pickRound(rand: () => number = Math.random): ReplayScenario[] {
  const families = new Map<string, ReplayScenario[]>();
  for (const s of SCENARIOS) families.set(familyOf(s), [...(families.get(familyOf(s)) ?? []), s]);
  const picks = [...families.values()].map((group) => group[Math.floor(rand() * group.length)]);
  return shuffle(picks, rand).slice(0, ROUNDS);
}

/** Chơi lại đúng 5 kịch bản của lượt vừa xong, thứ tự xáo lại. */
export function reshuffle(rounds: ReplayScenario[], rand: () => number = Math.random): ReplayScenario[] {
  return shuffle(rounds, rand);
}

export type RoundResult = {
  scenario: ReplayScenario;
  choice: ReplayAction | null;
  correct: boolean;
  /** Thời gian đã dùng để quyết định (ms); hết giờ là ROUND_SECONDS * 1000 */
  usedMs: number;
};

/** `have`/`need`: tiến độ tới thành tích (chỉ hiển thị thanh tiến độ ở màn tổng kết). */
export type Achievement = { id: string; title: string; detail: string; unlocked: boolean; have: number; need: number };

/** Thành tích của một lượt, tính từ kết quả thật của 5 ván; không lưu, không đổi ra phần thưởng. */
export function achievementsOf(results: RoundResult[], bestStreak: number): Achievement[] {
  const ok = (f: ReplayFamily) => results.some((r) => familyOf(r.scenario) === f && r.correct);
  const n = (...fs: ReplayFamily[]) => fs.filter(ok).length;
  const decided = results.filter((r) => r.choice !== null).length;
  return [
    { id: "streak", title: "Chuỗi 3 ván", detail: "Đúng 3 ván liên tiếp", unlocked: bestStreak >= 3, have: Math.min(bestStreak, 3), need: 3 },
    { id: "accumulation", title: "Bắt nhịp tích lũy", detail: "Đúng cả Spring và SOS", unlocked: ok("spring") && ok("sos"), have: n("spring", "sos"), need: 2 },
    { id: "distribution", title: "Né bẫy phân phối", detail: "Đúng cả UTAD và LPSY", unlocked: ok("utad") && ok("lpsy"), have: n("utad", "lpsy"), need: 2 },
    { id: "patience", title: "Đọc vị pha B", detail: "Đúng ván giữa vùng đi ngang", unlocked: ok("phase-b"), have: n("phase-b"), need: 1 },
    { id: "ontime", title: "Không để hết giờ", detail: "Quyết định cả 5 ván trong 20 giây", unlocked: results.length === ROUNDS && decided === ROUNDS, have: decided, need: ROUNDS },
  ];
}

/** Danh hiệu theo số ván đúng trong lượt 5 ván. */
export function titleFor(correct: number): { title: string; note: string } {
  if (correct >= ROUNDS) return { title: "Composite Man", note: "Đọc đúng cả 5 mẫu hình: bạn nhìn thị trường như dòng tiền lớn." };
  if (correct >= 3) return { title: "Thợ săn Spring", note: "Đã nhận ra phần lớn dấu vết cung cầu; xem lại ván sai để hoàn thiện." };
  return { title: "Tập sự Wyckoff", note: "Hãy chú ý khối lượng ở biên vùng giao dịch: đó là chìa khóa của Wyckoff." };
}

const BEST_KEY = "mamola.replay.best";
const SEEN_KEY = "mamola.replay.seen";
/** Giữ tối đa ngần này mã kịch bản đã chơi (mới nhất), đủ lớn hơn ngân hàng để không lặp, nhỏ hơn giới hạn của API */
const SEEN_MAX = 2500;

/** Mã các kịch bản thật đã chơi trên trình duyệt này, gửi kèm khi xin lượt mới để server không trả lại. */
export function readSeen(): string[] {
  try {
    const xs = JSON.parse(window.localStorage.getItem(SEEN_KEY) ?? "[]");
    return Array.isArray(xs) ? xs.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function markSeen(ids: string[]): void {
  try {
    const all = [...readSeen().filter((x) => !ids.includes(x)), ...ids].slice(-SEEN_MAX);
    window.localStorage.setItem(SEEN_KEY, JSON.stringify(all));
  } catch {
    // Trình duyệt chặn lưu: lượt sau có thể gặp lại kịch bản cũ
  }
}

/** Điểm cao nhất lưu ở trình duyệt (chưa lưu server, không đổi ra XP hay Ngọc). */
export function readBest(): number {
  try {
    return Number(window.localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

export function saveBest(score: number): number {
  const best = Math.max(readBest(), score);
  try {
    window.localStorage.setItem(BEST_KEY, String(best));
  } catch {
    // Trình duyệt chặn lưu: bỏ qua, điểm cao nhất chỉ còn trong lượt này
  }
  return best;
}
