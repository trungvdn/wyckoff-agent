// Đấu Trường Nến Mù (#103, docs/games.md#đấu-trường-nến-mù): kịch bản, đối thủ, phòng thách đấu, biểu đồ đã chơi.
// Luật đang chơi (10 hiệp, lưới đỡ, ba đai) ở `duelNet.ts`; luật cũ chỉ còn cho phòng tạo trước ngày đổi luật ở
// `duelClassic.ts`. Danh sách biểu đồ đã chơi chỉ lưu ở trình duyệt.
import type { ClassicRules, DuelFill } from "./duelClassic";
import { NET_RULES, type NetRules } from "./duelNet";

export type DuelBar = { o: number; h: number; l: number; c: number; v: number };
export type BotId = "novice" | "disciplined" | "composite";
/** Lời giải của hệ thống: 10 lựa chọn và mã lý do từng hiệp (`_system` ở wyckoff/duel_net.py) */
export type DuelSystem = { picks: string; why: SystemWhy[] };
export type SystemWhy = "enter" | "pull" | "hold" | "last" | "down" | "flat" | "low";
export type DuelScenario = {
  id: string;
  source: "real" | "synthetic";
  family: string;
  patternName: string;
  patternNote: string | null;
  /** Chỉ công bố ở màn tổng kết */
  symbol: string | null;
  /** Ngày đã định dạng dd/mm/yyyy từ server */
  startDate: string | null;
  endDate: string | null;
  events: { i: number; kind: string; date: string }[];
  phaseEnd: string | null;
  /** % giá từ nến 20 tới nến 80 */
  runChangePct: number;
  bars: DuelBar[];
  /** 10 lựa chọn của từng bot, mỗi hiệp một chữ (`Pick`) */
  bots: Record<BotId, string>;
  system: DuelSystem;
  rules: NetRules;
};
export type DuelRoundResponse = { source: "real" | "synthetic"; scenario: DuelScenario; total: number; unseen: number };
/** Biểu đồ của phòng thách đấu: không kèm bot, lời giải của hệ thống chỉ có sau khi đã đấu */
export type DuelRoomScenario = Omit<DuelScenario, "bots" | "system" | "rules">;

// ------------------------------------------------------------------------------------------------ thách đấu bạn bè

/** Tham số đường dẫn: `?phong=DUEL-XXXXX` mở phòng, `?giai=<mã giải nhóm>` gửi lời thách đấu tới giải. */
export const ROOM_PARAM = "phong";
export const LEAGUE_PARAM = "giai";
export type DuelRoomEntry = {
  nickname: string;
  role: "owner" | "guest";
  you: boolean;
  /** null khi người xem chưa đấu phòng này (không lộ mục tiêu trước khi chơi) */
  roiPct: number | null;
  finalNavVnd: number | null;
  /** Kết quả của người nhận so với chủ phòng; chủ phòng là null */
  outcome: Outcome | null;
  at: string;
};
export type DuelRoom = {
  code: string;
  createdAt: string;
  expiresAt: string;
  /** Còn nhận thách đấu (chưa quá 7 ngày) */
  open: boolean;
  /** `played`: chủ phòng đã đấu lượt của mình (tạo phòng trước ở sảnh thì chủ phòng đấu sau) */
  owner: { nickname: string; you: boolean; played: boolean };
  league: { code: string; name: string } | null;
  scenario: DuelRoomScenario;
  /** Phòng tạo trước 23/12/2026 theo luật cũ (`isNetRules` là false) */
  rules: NetRules | ClassicRules;
  system: DuelSystem | null;
  /** 10 lựa chọn của người xem; null khi chưa đấu hoặc phòng luật cũ */
  myPicks: string | null;
  /** Đối thủ của người xem: chủ phòng (với người nhận), người đấu trước nhất (với chủ phòng); null khi chưa có ai */
  ghost: { nickname: string; role: "owner" | "guest"; fills: DuelFill[]; picks: string | null; finalNavVnd: number | null; roiPct: number | null } | null;
  played: boolean;
  mine: DuelRoomEntry | null;
  entries: DuelRoomEntry[];
  /** Chỉ có trong phản hồi của lượt vừa đấu */
  result?: { outcome: Outcome | null; roiPct: number; finalNavVnd: number; foeRoiPct: number | null; seeds: number };
};

export const isNetRules = (r: NetRules | ClassicRules): r is NetRules => "version" in r && r.version === NET_RULES;

/** Đường dẫn đầy đủ của phòng để gửi bạn bè. */
export const roomUrl = (code: string) =>
  `${typeof window === "undefined" ? "" : window.location.origin}/tro-choi/dau-truong-nen-mu?${ROOM_PARAM}=${encodeURIComponent(code)}`;

export type Outcome = "win" | "draw" | "lose";

export const BOTS: Record<BotId, { name: string; level: string; style: string }> = {
  novice: { name: "Tập sự", level: "Dễ", style: "Hay đuổi nến xanh, ngã là nhảy vào lại" },
  disciplined: { name: "Trader Kỷ Luật", level: "Vừa", style: "Chờ giá mạnh mới vào, lưới xa, có lãi là kéo" },
  composite: { name: "Composite Man", level: "Khó", style: "Rình đáy vắng người, bán ở đỉnh vắng người" },
};
export const BOT_ORDER: BotId[] = ["novice", "disciplined", "composite"];

/** % làm tròn 2 chữ số để màu và dấu khớp với số hiển thị (-0,004 -> 0, không "-0,00%"). */
export const round2 = (x: number) => Math.round(x * 100) / 100 || 0;

// ------------------------------------------------------------------------------------------------ lưu trữ

const SEEN_KEY = "mamola.duel.seen";
const SEEN_MAX = 1000;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw == null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Trình duyệt chặn lưu: số chỉ còn trong trận này
  }
}

export const readSeen = (): string[] => {
  const xs = read<unknown>(SEEN_KEY, []);
  return Array.isArray(xs) ? xs.filter((x): x is string => typeof x === "string") : [];
};

export function markSeen(id: string): void {
  write(SEEN_KEY, [...readSeen().filter((x) => x !== id), id].slice(-SEEN_MAX));
}
