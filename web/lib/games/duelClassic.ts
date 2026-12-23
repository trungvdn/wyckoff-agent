// Luật cũ của Đấu Trường Nến Mù (mua tất tay, bán hết, mỗi giây một nến), chép `Book` của wyckoff/duel.py. Chỉ còn cho
// phòng thách đấu tạo trước ngày đổi luật (`components/games/duel/classic/`): phòng mở 7 ngày, sau đó xóa được cả hai.
import { type DuelBar, type DuelRoom, type Outcome } from "./duel";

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
export type ClassicRules = {
  capitalVnd: number; feePct: number; sellTaxPct: number; lot: number;
  maxBuys: number; maxSells: number; leadBars: number; runBars: number;
};

/** Nhật ký lệnh gửi server chấm lại (`score_orders`): chỉ Mua, Bán của người chơi, không tất toán. */
export type DuelOrder = { i: number; side: "BUY" | "SELL" };
export const ordersOf = (fills: DuelFill[]): DuelOrder[] =>
  fills.flatMap((f) => (f.side === "SETTLE" ? [] : [{ i: f.i, side: f.side }]));

/** Giá nghìn đồng ra đồng: 24.55 -> 24550 (như `to_vnd` của server). */
export const toVnd = (priceK: number) => Math.round(priceK * 1000);

/** `pct`% của `vnd`, làm tròn tới đồng, nửa đồng lên (như `pct_of` của server): (98200000, 0.15) -> 147300. */
export function pctOf(vnd: number, pct: number): number {
  const bp = Math.round(pct * 100);           // 0,15% -> 15 phần vạn: nhân số nguyên, không sai số dấu phẩy động
  return Math.round((vnd * bp) / 10000);
}

export type Book = { cash: number; qty: number; buys: number; sells: number; fills: DuelFill[] };

export const newBook = (rules: ClassicRules): Book => ({ cash: rules.capitalVnd, qty: 0, buys: 0, sells: 0, fills: [] });

/** Mua tất tay ở giá đóng cửa: số lô lớn nhất trả được cả phí; null khi hết lượt, đang giữ hoặc không đủ một lô. */
export function buyAll(book: Book, rules: ClassicRules, i: number, priceK: number): Book | null {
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
export function sellAll(book: Book, rules: ClassicRules, i: number, priceK: number, settle = false): Book | null {
  if (book.qty <= 0 || (!settle && book.sells >= rules.maxSells)) return null;
  const value = toVnd(priceK) * book.qty;
  const fee = pctOf(value, rules.feePct);
  const tax = pctOf(value, rules.sellTaxPct);
  const cash = book.cash + value - fee - tax;
  const fill: DuelFill = { i, side: settle ? "SETTLE" : "SELL", price: priceK, qty: book.qty, value, fee, tax, cash, reason: "" };
  return { cash, qty: 0, buys: book.buys, sells: settle ? book.sells : book.sells + 1, fills: [...book.fills, fill] };
}

/** Sổ của bot tính tới nến `cur` từ danh sách lệnh server trả (chỉ các lệnh đã khớp tới lúc đó). */
export function botBookAt(rules: ClassicRules, fills: DuelFill[], cur: number): Book {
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
export const roiPct = (nav: number, rules: ClassicRules) => (nav / rules.capitalVnd - 1) * 100;

/** Giá mua của vị thế đang giữ (mua tất tay một lần nên là giá khớp lệnh Mua cuối). */
export function entryOf(book: Book): DuelFill | null {
  const last = book.fills[book.fills.length - 1];
  return book.qty > 0 && last?.side === "BUY" ? last : null;
}

export function outcomeOf(mePct: number, foePct: number): Outcome {
  if (Math.abs(mePct - foePct) < DRAW_PCT) return "draw";
  return mePct > foePct ? "win" : "lose";
}

/** Một giây một nến */
export const BAR_MS = 1000;
export const COUNTDOWN_SECONDS = 3;
/** Chênh dưới 0,1 điểm % là hòa, như `DRAW_PCT` ở wyckoff/duel.py */
const DRAW_PCT = 0.1;

/** Đối thủ của phòng: lệnh chạy lại theo từng nến; `pending` khi chưa có ai để đấu cùng */
export type ClassicFoe = { name: string; fills: DuelFill[]; finalNavVnd: number; pending: boolean };
export function classicFoe(room: DuelRoom): ClassicFoe {
  const g = room.ghost;
  if (!g) return { name: room.owner.you ? "Bạn bè (chưa đấu)" : `${room.owner.nickname} (chưa đấu)`, fills: [], finalNavVnd: room.rules.capitalVnd, pending: true };
  return { name: g.nickname, fills: g.fills, finalNavVnd: g.fills.at(-1)?.cash ?? room.rules.capitalVnd, pending: false };
}
