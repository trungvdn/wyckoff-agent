// Thử Thách Bản Lĩnh Vào Lệnh (#103, wyckoff/order_drill.py, docs/games.md#thử-thách-bản-lĩnh-vào-lệnh): kiểu dữ liệu
// của bản tin tình huống và bảng chấm, cùng phần ước tính ở thẻ Đặt lệnh của trò chơi (khối lượng tối đa theo 25/50/75/100%,
// giá trị lệnh, Rtt dự kiến). Ước tính dùng cùng công thức với server (phí, phong tỏa theo trần cho ATO/ATC/MP, Margin
// 50%, Rtt = NAV / giá trị ký quỹ × 100) như `components/paper/estimate.ts`; điểm và Rtt chính thức do server trả về.

export type DrillSession = "ato" | "continuous" | "atc";
export type DrillKind = "LO" | "ATO" | "ATC" | "MP";
export type DrillSide = "buy" | "sell";
export type DrillFunding = "cash" | "margin";

export type DrillBar = { o: number; h: number; l: number; c: number; v: number; today?: boolean };
export type DrillLevel = { price: number; qty: number };

export type DrillAccount = {
  cash: number; debt: number; market_value: number; nav: number; rtt_pct: number | null;
  holding: { qty: number; avg_price: number } | null;
  marginable: boolean; margin_ratio_pct: number; margin_limit: number;
  call_pct: number; force_pct: number; fee_pct: number; tax_pct: number;
};

export type DrillBrief = {
  id: string; session: DrillSession; session_label: string; clock: string; symbol: string; exchange: string;
  title: string; context: string; ref: number; ceiling: number; floor: number; tick_bands: [number, number][];
  indicative: number; indicative_label: string; support: number; resistance: number; avg_volume: number;
  book: { bids: DrillLevel[]; asks: DrillLevel[] }; bars: DrillBar[]; account: DrillAccount;
  theses: { id: string; text: string }[]; seconds: number;
};

export type DrillOrderInput = {
  scenario: string; side: DrillSide; kind: DrillKind; price: number | null; qty: number; funding: DrillFunding; thesis: string;
};

export type DrillPillar = { id: "kind" | "price" | "size" | "risk"; title: string; score: number; max: number; note: string; trap: string | null };

export type DrillScore = {
  scenario: string; total: number; passed: boolean; timeout: boolean; pass_score: number;
  pillars: DrillPillar[]; traps: string[]; thesis_ok: boolean; tip: string; lesson: string;
  order: null | {
    side: DrillSide; kind: DrillKind; price: number | null; fill: number; qty: number; funding: DrillFunding;
    value: number; fee: number; tax: number; borrow: number; size_pct: number;
    rtt_before: number | null; rtt_after: number | null; nav_after: number; debt_after: number;
  };
};

/** Một vòng đã chơi: bản tin, lệnh gửi (để server chấm lại thưởng cả ván), bảng chấm, thời gian dùng. */
export type DrillRound = { brief: DrillBrief; input: DrillOrderInput | null; score: DrillScore; ms: number };

export const ROUNDS = 3;
export const PASS_SCORE = 85;
export const SEEDS_PASS = 30;
export const SEEDS_FAIL = 10;
export const WARN_SECONDS = 15;
export const KINDS: DrillKind[] = ["LO", "ATO", "ATC", "MP"];
export const KIND_LABEL: Record<DrillKind, string> = { LO: "LO (giới hạn)", ATO: "ATO (mở cửa)", ATC: "ATC (đóng cửa)", MP: "MP (thị trường)" };
export const QUICK_PCTS = [25, 50, 75, 100] as const;
const LOT = 100;

/** Hạt Mầm của một vòng theo luật server (`seeds_for`): đạt +30, chưa đạt +10, hết giờ 0. */
export const seedsOf = (s: DrillScore) => (s.timeout ? 0 : s.passed ? SEEDS_PASS : SEEDS_FAIL);

const toVnd = (k: number) => Math.round(k * 1000);
const pctOf = (v: number, pct: number) => Math.round((v * pct) / 100);

/** Giá dùng để tính giá trị lệnh và Rtt: LO theo giá đặt, ATO/ATC theo giá dự kiến, MP theo giá tốt nhất bên kia. */
export function fillPrice(b: DrillBrief, side: DrillSide, kind: DrillKind, price: number | null): number | null {
  if (kind === "LO") return price;
  if (kind === "MP") return (side === "buy" ? b.book.asks[0]?.price : b.book.bids[0]?.price) ?? b.indicative;
  return b.indicative;
}

/** Khối lượng tối đa: mua theo tiền mặt (Margin 50% thì gấp đôi), phong tỏa theo giá đặt hoặc giá trần; bán theo số
 *  cổ phiếu đang giữ. Làm tròn xuống lô 100. */
export function maxQty(b: DrillBrief, side: DrillSide, kind: DrillKind, price: number | null, funding: DrillFunding): number {
  if (side === "sell") return b.account.holding?.qty ?? 0;
  const lock = kind === "LO" ? price : b.ceiling;
  if (lock == null || lock <= 0) return 0;
  const per = toVnd(lock);
  const own = funding === "margin" ? 1 - b.account.margin_ratio_pct / 100 : 1;
  const n = b.account.cash / (per * own + (per * b.account.fee_pct) / 100);
  return Math.max(0, Math.floor(n / LOT) * LOT);
}

export const quickQty = (max: number, pct: number) => Math.max(0, Math.floor((max * pct) / 100 / LOT) * LOT);

/** Ước tính sau lệnh: giá trị, phần vay, tỷ trọng, Rtt (null khi không có dư nợ). */
export function previewOrder(b: DrillBrief, o: { side: DrillSide; kind: DrillKind; price: number | null; qty: number; funding: DrillFunding }) {
  const fill = fillPrice(b, o.side, o.kind, o.price);
  if (fill == null || !(o.qty > 0)) return null;
  const a = b.account;
  const value = toVnd(fill) * o.qty;
  const fee = pctOf(value, a.fee_pct);
  let cash = a.cash, debt = a.debt, mv = a.market_value, borrow = 0, sizePct = 0;
  if (o.side === "buy") {
    borrow = o.funding === "margin" ? pctOf(value, a.margin_ratio_pct) : 0;
    cash -= value - borrow + fee;
    debt += borrow;
    mv += value;
    sizePct = a.nav > 0 ? (value / a.nav) * 100 : 0;
  } else {
    const held = a.holding?.qty ?? 0;
    const proceeds = value - fee - pctOf(value, a.tax_pct);
    const repay = Math.min(debt, proceeds);
    debt -= repay;
    cash += proceeds - repay;
    mv = held > 0 ? Math.round((a.market_value * (held - Math.min(o.qty, held))) / held) : 0;
    sizePct = held > 0 ? (o.qty / held) * 100 : 0;
  }
  const nav = cash + mv - debt;
  const rtt = debt > 0 && mv > 0 ? (nav / mv) * 100 : null;
  return { value, fee, borrow, sizePct, rtt, debt };
}

/** Vùng của Rtt theo ngưỡng server: An toàn, Cảnh báo (Call), Giải chấp. */
export function rttZone(rtt: number | null, a: DrillAccount): "safe" | "call" | "force" | null {
  if (rtt == null) return null;
  if (rtt >= a.call_pct) return "safe";
  return rtt >= a.force_pct ? "call" : "force";
}
