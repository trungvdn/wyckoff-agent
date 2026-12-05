// Đấu Trường Nến Mù (#103, docs/games.md#đấu-trường-nến-mù): kiểu dữ liệu, luật khớp lệnh, NAV, chấm trận, lưu trữ.
// Kịch bản và lệnh của ba bot do `POST /api/games/duel/round` trả (wyckoff/duel.py, wyckoff/duel_bank.py): bot chạy ở
// server và chỉ thấy các nến đã hiện. Lệnh của người chơi tính ở đây bằng đúng công thức của `Book` trong
// wyckoff/duel.py (mua tất tay theo lô 100, bán hết, khớp giá đóng cửa, phí mỗi chiều, thuế bán; tiền số nguyên đồng).
// Hạt Mầm, kỷ lục, danh sách kịch bản đã chơi chỉ lưu ở trình duyệt.

export type DuelBar = { o: number; h: number; l: number; c: number; v: number };
export type DuelSide = "BUY" | "SELL" | "SETTLE";
export type DuelFill = {
  /** Vị trí nến (0..79) */
  i: number;
  side: DuelSide;
  /** Giá khớp, nghìn đồng */
  price: number;
  qty: number;
  /** Giá trị, phí, thuế, tiền mặt sau lệnh: đồng */
  value: number;
  fee: number;
  tax: number;
  cash: number;
  reason: string;
};
export type BotId = "novice" | "disciplined" | "composite";
export type DuelRules = {
  capitalVnd: number; feePct: number; sellTaxPct: number; lot: number;
  maxBuys: number; maxSells: number; leadBars: number; runBars: number;
};
export type DuelScenario = {
  id: string;
  source: "real" | "synthetic";
  family: string;
  patternName: string;
  patternNote: string | null;
  /** Chỉ công bố ở màn tổng kết */
  symbol: string | null;
  startDate: string | null;
  endDate: string | null;
  events: { i: number; kind: string; date: string }[];
  phaseEnd: string | null;
  /** % giá từ nến 20 tới nến 80 */
  runChangePct: number;
  bars: DuelBar[];
  bots: Record<BotId, { fills: DuelFill[]; finalNavVnd: number }>;
  rules: DuelRules;
};
export type DuelRoundResponse = { source: "real" | "synthetic"; scenario: DuelScenario; total: number; unseen: number };
/** Biểu đồ và luật của một trận, không kèm lệnh bot (trận với bạn bè dùng lệnh của chủ phòng) */
export type DuelArena = Omit<DuelScenario, "bots">;

/** Đối thủ đang đấu: một trong ba bot hoặc chủ phòng thách đấu (bóng ma chạy lại lệnh của họ theo từng nến). */
export type DuelFoe = {
  kind: BotId | "friend"; name: string; fills: DuelFill[]; finalNavVnd: number;
  /** Phòng chưa có ai để đấu cùng: trận chạy một mình, kết quả chờ đối thủ */
  pending?: boolean;
};

export const botFoe = (s: DuelScenario, bot: BotId): DuelFoe => ({ kind: bot, name: BOTS[bot].name, ...s.bots[bot] });

/** Nhật ký lệnh gửi server chấm lại (`score_orders`): chỉ Mua, Bán của người chơi, không tất toán. */
export type DuelOrder = { i: number; side: "BUY" | "SELL" };
export const ordersOf = (fills: DuelFill[]): DuelOrder[] =>
  fills.flatMap((f) => (f.side === "SETTLE" ? [] : [{ i: f.i, side: f.side }]));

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
  scenario: Omit<DuelArena, "rules">;
  rules: DuelRules;
  /** Đối thủ của người xem: chủ phòng (với người nhận), người đấu trước nhất (với chủ phòng); null khi chưa có ai */
  ghost: { nickname: string; role: "owner" | "guest"; fills: DuelFill[]; finalNavVnd: number | null; roiPct: number | null } | null;
  played: boolean;
  mine: DuelRoomEntry | null;
  entries: DuelRoomEntry[];
  /** Chỉ có trong phản hồi của lượt vừa đấu */
  result?: { outcome: Outcome | null; roiPct: number; finalNavVnd: number; foeRoiPct: number | null };
};

export const roomArena = (room: DuelRoom): DuelArena => ({ ...room.scenario, rules: room.rules });

/** Bóng ma của đối thủ: tài sản cuối là tiền mặt sau lệnh cuối (luôn có tất toán nếu còn giữ). Chưa có ai để đấu cùng
 *  thì đối thủ "chờ": không lệnh, kết quả có sau khi người kia đấu. */
export function roomFoe(room: DuelRoom): DuelFoe {
  const g = room.ghost;
  if (!g) {
    return { kind: "friend", name: room.owner.you ? "Bạn bè (chưa đấu)" : `${room.owner.nickname} (chưa đấu)`, fills: [], finalNavVnd: room.rules.capitalVnd, pending: true };
  }
  const last = g.fills[g.fills.length - 1];
  return { kind: "friend", name: g.nickname, fills: g.fills, finalNavVnd: last ? last.cash : room.rules.capitalVnd };
}

/** Đường dẫn đầy đủ của phòng để gửi bạn bè. */
export const roomUrl = (code: string) =>
  `${typeof window === "undefined" ? "" : window.location.origin}/tro-choi/dau-truong-nen-mu?${ROOM_PARAM}=${encodeURIComponent(code)}`;

/** Một giây một nến */
export const BAR_MS = 1000;
export const COUNTDOWN_SECONDS = 3;
/** Chênh lệch lợi nhuận dưới ngưỡng này (điểm %) là hòa, như `DRAW_PCT` ở wyckoff/duel.py */
export const DRAW_PCT = 0.1;
export const SEEDS: Record<Outcome, number> = { win: 20, draw: 10, lose: 5 };
export type Outcome = "win" | "draw" | "lose";

export type BotInfo = {
  name: string;
  /** Độ khó: Dễ, Vừa, Khó */
  level: string;
  stars: 1 | 2 | 3;
  style: string;
  /** Quy tắc tách nhãn và giá trị (khớp với bot ở wyckoff/duel.py) */
  entry: string;
  stop: string;
  take: string;
};

export const BOTS: Record<BotId, BotInfo> = {
  novice: {
    name: "Tập sự",
    level: "Dễ",
    stars: 1,
    style: "Theo cảm tính, hay mua đuổi.",
    entry: "Nến xanh lớn bất thường, đôi khi vào ngẫu nhiên",
    stop: "-12% (cắt muộn)",
    take: "Từ +3%, bán thất thường",
  },
  disciplined: {
    name: "Trader Kỷ Luật",
    level: "Vừa",
    stars: 2,
    style: "Theo xu hướng, giữ đúng điểm cắt lỗ.",
    entry: "Vượt đỉnh 10 nến, khối lượng trên trung bình",
    stop: "-5%",
    take: "+10%",
  },
  composite: {
    name: "Composite Man Bot",
    level: "Khó",
    stars: 3,
    style: "Đọc dấu vết dòng tiền lớn theo Wyckoff.",
    entry: "Spring hoặc SOS",
    stop: "Đóng cửa thủng lại hỗ trợ",
    take: "Khi có UTAD",
  },
};
export const BOT_ORDER: BotId[] = ["novice", "disciplined", "composite"];

/** Giá nghìn đồng ra đồng: 24.55 -> 24550 (như `to_vnd` của server). */
export const toVnd = (priceK: number) => Math.round(priceK * 1000);

/** `pct`% của `vnd`, làm tròn tới đồng, nửa đồng lên (như `pct_of` của server): (98200000, 0.15) -> 147300. */
export function pctOf(vnd: number, pct: number): number {
  const bp = Math.round(pct * 100);           // 0,15% -> 15 phần vạn: nhân số nguyên, không sai số dấu phẩy động
  return Math.round((vnd * bp) / 10000);
}

export type Book = { cash: number; qty: number; buys: number; sells: number; fills: DuelFill[] };

export const newBook = (rules: DuelRules): Book => ({ cash: rules.capitalVnd, qty: 0, buys: 0, sells: 0, fills: [] });

/** Mua tất tay ở giá đóng cửa: số lô lớn nhất trả được cả phí; null khi hết lượt, đang giữ hoặc không đủ một lô. */
export function buyAll(book: Book, rules: DuelRules, i: number, priceK: number): Book | null {
  if (book.buys >= rules.maxBuys || book.qty > 0) return null;
  const p = toVnd(priceK);
  if (p <= 0) return null;
  let lots = Math.floor(book.cash / (p * rules.lot * (1 + rules.feePct / 100)));
  while (lots > 0 && p * rules.lot * lots + pctOf(p * rules.lot * lots, rules.feePct) > book.cash) lots -= 1;
  if (lots <= 0) return null;
  const qty = lots * rules.lot;
  const value = p * qty;
  const fee = pctOf(value, rules.feePct);
  const cash = book.cash - value - fee;
  const fill: DuelFill = { i, side: "BUY", price: priceK, qty, value, fee, tax: 0, cash, reason: "" };
  return { cash, qty, buys: book.buys + 1, sells: book.sells, fills: [...book.fills, fill] };
}

/** Bán hết ở giá đóng cửa; `settle` là tất toán cuối trận, không tính lượt Bán. */
export function sellAll(book: Book, rules: DuelRules, i: number, priceK: number, settle = false): Book | null {
  if (book.qty <= 0 || (!settle && book.sells >= rules.maxSells)) return null;
  const value = toVnd(priceK) * book.qty;
  const fee = pctOf(value, rules.feePct);
  const tax = pctOf(value, rules.sellTaxPct);
  const cash = book.cash + value - fee - tax;
  const fill: DuelFill = { i, side: settle ? "SETTLE" : "SELL", price: priceK, qty: book.qty, value, fee, tax, cash, reason: "" };
  return { cash, qty: 0, buys: book.buys, sells: settle ? book.sells : book.sells + 1, fills: [...book.fills, fill] };
}

/** Sổ của bot tính tới nến `cur` từ danh sách lệnh server trả (chỉ các lệnh đã khớp tới lúc đó). */
export function botBookAt(rules: DuelRules, fills: DuelFill[], cur: number): Book {
  const done = fills.filter((f) => f.i <= cur);
  const last = done[done.length - 1];
  return {
    cash: last ? last.cash : rules.capitalVnd,
    qty: last && last.side === "BUY" ? last.qty : 0,
    buys: done.filter((f) => f.side === "BUY").length,
    sells: done.filter((f) => f.side === "SELL").length,
    fills: done,
  };
}

/** Tài sản theo giá đóng cửa nến `cur` (chưa trừ phí, thuế khi bán): tiền mặt + cổ phiếu. */
export const navOf = (book: Book, bars: DuelBar[], cur: number) => book.cash + book.qty * toVnd(bars[cur].c);

/** % lợi nhuận so với vốn, không làm tròn (chỉ làm tròn khi hiển thị). */
export const roiPct = (nav: number, rules: DuelRules) => (nav / rules.capitalVnd - 1) * 100;

/** % làm tròn 2 chữ số để màu và dấu khớp với số hiển thị (-0,004 -> 0, không "-0,00%"). */
export const round2 = (x: number) => Math.round(x * 100) / 100 || 0;

/** Giá mua của vị thế đang giữ (mua tất tay một lần nên là giá khớp lệnh Mua cuối). */
export function entryOf(book: Book): DuelFill | null {
  const last = book.fills[book.fills.length - 1];
  return book.qty > 0 && last?.side === "BUY" ? last : null;
}

export function outcomeOf(mePct: number, foePct: number): Outcome {
  if (Math.abs(mePct - foePct) < DRAW_PCT) return "draw";
  return mePct > foePct ? "win" : "lose";
}

/** Pha xử lý đỉnh nhất: cặp Mua -> Bán (hoặc tất toán) có tỷ suất cao nhất, tính cả phí, thuế. */
export function bestTrade(fills: DuelFill[]): { buy: DuelFill; sell: DuelFill; pct: number } | null {
  let best: { buy: DuelFill; sell: DuelFill; pct: number } | null = null;
  for (let k = 0; k + 1 < fills.length; k += 1) {
    const buy = fills[k];
    const sell = fills[k + 1];
    if (buy.side !== "BUY" || sell.side === "BUY") continue;
    const pct = ((sell.value - sell.fee - sell.tax) / (buy.value + buy.fee) - 1) * 100;
    if (!best || pct > best.pct) best = { buy, sell, pct };
  }
  return best;
}

/** Tổng phí và thuế đã trả. */
export const costsOf = (fills: DuelFill[]) => fills.reduce((s, f) => s + f.fee + f.tax, 0);

// ------------------------------------------------------------------------------------------------ lưu trữ

const SEEDS_KEY = "mamola.duel.seeds";
const RECORD_KEY = "mamola.duel.record";
const SEEN_KEY = "mamola.duel.seen";
const SEEN_MAX = 1000;

export type DuelRecord = { win: number; draw: number; lose: number; bestPct: number | null };
const EMPTY_RECORD: DuelRecord = { win: 0, draw: 0, lose: 0, bestPct: null };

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

export const readSeeds = (): number => Number(read(SEEDS_KEY, 0)) || 0;

let recordCache: { raw: string | null; value: DuelRecord } | null = null;
/** Thành tích ở trình duyệt; trả cùng một object khi chưa đổi (dùng được với useSyncExternalStore). */
export function readRecord(): DuelRecord {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(RECORD_KEY);
  } catch {
    raw = null;
  }
  if (recordCache && recordCache.raw === raw) return recordCache.value;
  let value = EMPTY_RECORD;
  try {
    const x = raw ? JSON.parse(raw) : null;
    if (x && typeof x === "object") value = { ...EMPTY_RECORD, ...x };
  } catch {
    value = EMPTY_RECORD;
  }
  recordCache = { raw, value };
  return value;
}
export const EMPTY_DUEL_RECORD = EMPTY_RECORD;

/** Ghi kết quả một trận: cộng Hạt Mầm, thắng / hòa / thua, % lợi nhuận cao nhất. Trả tổng Hạt Mầm và kỷ lục mới. */
export function saveResult(outcome: Outcome, mePct: number): { seeds: number; record: DuelRecord; newBest: boolean } {
  const seeds = readSeeds() + SEEDS[outcome];
  write(SEEDS_KEY, seeds);
  const before = readRecord();
  const newBest = before.bestPct == null || mePct > before.bestPct;
  const record = { ...before, [outcome]: before[outcome] + 1, bestPct: newBest ? mePct : before.bestPct };
  write(RECORD_KEY, record);
  return { seeds, record, newBest };
}

export const readSeen = (): string[] => {
  const xs = read<unknown>(SEEN_KEY, []);
  return Array.isArray(xs) ? xs.filter((x): x is string => typeof x === "string") : [];
};

export function markSeen(id: string): void {
  write(SEEN_KEY, [...readSeen().filter((x) => x !== id), id].slice(-SEEN_MAX));
}
